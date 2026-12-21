import { normalizePhone } from './formatters';
import { downloadBlob } from './downloadHelper';

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 2000;

const TEMPLATE_HEADERS = ['Ism familiya', 'Telefon', "Tug'ilgan sana", 'Allergiya', 'Izoh'];

// Accepted header names (uz or en), compared in lower case.
const HEADER_ALIASES = {
  name: ['ism familiya', 'ism', 'f.i.sh', 'name', 'full name', 'patient name'],
  phone: ['telefon', 'telefon raqami', 'phone', 'phone number'],
  birthdate: ["tug'ilgan sana", 'tugilgan sana', 'birthdate', 'birth date', 'date of birth', 'dob'],
  allergies: ['allergiya', 'allergies', 'allergy'],
  notes: ['izoh', 'izohlar', 'notes', 'note', 'comment'],
};

/** Error with a code that the UI turns into a translated message. */
export class ImportFileError extends Error {
  constructor(code, details = {}) {
    super(code);
    this.name = 'ImportFileError';
    this.code = code;
    this.details = details;
  }
}

const loadExcelJS = async () => {
  const module = await import('exceljs');
  return module.default || module;
};

export async function downloadPatientTemplate() {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Bemorlar', { views: [{ state: 'frozen', ySplit: 1 }] });

  sheet.columns = TEMPLATE_HEADERS.map((header, i) => ({
    header,
    width: [30, 20, 18, 28, 36][i],
    // Text format keeps Excel from turning "+998 90 ..." or "03.05.1990" into numbers or dates.
    style: i === 1 || i === 2 ? { numFmt: '@' } : {},
  }));

  const headerRow = sheet.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0E7490' } };
    cell.alignment = { vertical: 'middle' };
  });

  const buffer = await workbook.xlsx.writeBuffer();
  downloadBlob(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    'DentUz_Bemorlar_shablon.xlsx',
  );
}

const normalizeHeader = (value) => String(value ?? '')
  .toLowerCase()
  .replace(/[ʻʼ’‘`´]/g, "'")
  .trim();

/** Plain text of a cell, whatever exceljs returns for it (rich text, formula, hyperlink, number). */
function cellText(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return '';
  if (typeof value === 'object') {
    if (Array.isArray(value.richText)) return value.richText.map((part) => part.text).join('').trim();
    if ('result' in value) return cellText(value.result);
    if ('text' in value) return cellText(value.text);
    return '';
  }
  return String(value).trim();
}

const pad = (n) => String(n).padStart(2, '0');

function toIsoDate(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return valid ? `${year}-${pad(month)}-${pad(day)}` : null;
}

/** Returns YYYY-MM-DD, '' for an empty cell, or null when the value is not a date. */
function parseBirthdate(value) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : toIsoDate(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
  }
  const text = cellText(value);
  if (!text) return '';
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/);
  if (iso) return toIsoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const local = text.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (local) return toIsoDate(Number(local[3]), Number(local[2]), Number(local[1]));
  return null;
}

function findColumns(headerRow) {
  const columns = {};
  headerRow.eachCell((cell, index) => {
    const header = normalizeHeader(cellText(cell.value));
    const field = Object.keys(HEADER_ALIASES).find((key) => HEADER_ALIASES[key].includes(header));
    if (field && !columns[field]) columns[field] = index;
  });
  return columns;
}

/**
 * Reads the first sheet of an .xlsx file.
 * Returns { entries: [{ line, data }], invalid: [{ line, reason }] } where `line` is the Excel row number
 * and reason is 'name' or 'birthdate'. Throws ImportFileError for an unusable file.
 */
export async function parsePatientsExcel(file) {
  if (file.size > MAX_IMPORT_FILE_BYTES) throw new ImportFileError('fileTooLarge');

  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(await file.arrayBuffer());
  } catch {
    throw new ImportFileError('unreadable');
  }

  const sheet = workbook.worksheets[0];
  if (!sheet) throw new ImportFileError('unreadable');

  const columns = findColumns(sheet.getRow(1));
  if (!columns.name) throw new ImportFileError('missingNameColumn');

  const entries = [];
  const invalid = [];
  sheet.eachRow((row, line) => {
    if (line === 1) return;
    const get = (field) => (columns[field] ? row.getCell(columns[field]).value : null);
    const name = cellText(get('name'));
    const phone = cellText(get('phone'));
    const allergies = cellText(get('allergies'));
    const notes = cellText(get('notes'));
    const rawBirthdate = get('birthdate');
    const birthdate = parseBirthdate(rawBirthdate);

    const blank = !name && !phone && !allergies && !notes && birthdate === '';
    if (blank) return;
    if (!name) {
      invalid.push({ line, reason: 'name' });
    } else if (birthdate === null) {
      invalid.push({ line, reason: 'birthdate' });
    } else {
      entries.push({ line, data: { name, phone: phone ? normalizePhone(phone) : '', birthdate, allergies, notes } });
    }
  });

  if (entries.length + invalid.length > MAX_IMPORT_ROWS) {
    throw new ImportFileError('tooManyRows', { max: MAX_IMPORT_ROWS });
  }
  return { entries, invalid };
}
