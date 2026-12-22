import { escapeRecord } from './html';
import { formatFinanceDate, formatPhone, formatUZS } from './formatters';

/*
 * Internal payment receipts. DentUz is not connected to the tax authority, so these
 * documents must never carry fiscal numbers or claim a fiscal registration.
 */
const NOTICE = "Ichki kvitansiya. Fiskal chek o'rnini bosmaydi.";

const line = (label, value) => (value ? `<div class="row"><span>${label}</span><b>${value}</b></div>` : '');

function prepare(invoice, clinic) {
  const inv = escapeRecord({ ...invoice, date: formatFinanceDate(invoice.date, 'uz') });
  const org = escapeRecord({ ...clinic, phone: clinic?.phone ? formatPhone(clinic.phone) : '' });
  const status = invoice.status === 'paid' ? "To'langan" : invoice.status === 'partial' ? "Qisman to'langan" : "To'lanmagan";
  return { inv, org, status };
}

const totals = (invoice) => `
  <div class="row"><span>Hisob summasi:</span><b>${formatUZS(invoice.amount, true, 'uz')}</b></div>
  <div class="row total"><span>TO'LANDI:</span><b>${formatUZS(invoice.paidAmount, true, 'uz')}</b></div>
  ${invoice.debt > 0 ? `<div class="row"><span>Qoldiq qarz:</span><b>${formatUZS(invoice.debt, true, 'uz')}</b></div>` : ''}`;

function thermalHtml(invoice, clinic) {
  const { inv, org, status } = prepare(invoice, clinic);
  return `<!DOCTYPE html><html lang="uz"><head><meta charset="utf-8"><title>Kvitansiya ${inv.id}</title><style>
    @page { size: 80mm auto; margin: 0; }
    * { box-sizing: border-box; margin: 0; }
    body { font: 11px/1.4 'Courier New', monospace; color: #000; background: #fff; width: 76mm; margin: 0 auto; padding: 6mm 4mm; }
    .center { text-align: center; } h1 { font-size: 14px; } small { font-size: 9px; }
    .row { display: flex; justify-content: space-between; gap: 8px; margin: 2px 0; } .row b { text-align: right; overflow-wrap: anywhere; }
    hr { border: 0; border-top: 1px dashed #000; margin: 6px 0; } .total { font-size: 14px; margin: 5px 0; }
  </style></head><body>
    <div class="center"><h1>${org.name || 'Klinika'}</h1><small>${[org.address, org.phone].filter(Boolean).join('<br>')}</small></div>
    <hr><div class="center"><b>TO'LOV KVITANSIYASI</b></div>
    ${line('Raqami:', inv.id)}${line('Sana:', inv.date)}
    <hr>${line('Bemor:', inv.patient)}${line('Karta ID:', inv.patientId)}${line('Shifokor:', inv.doctor)}${line('Muolaja:', inv.procedure)}
    <hr>${totals(invoice)}${line("To'lov usuli:", inv.method)}${line('Holati:', status)}
    <hr><div class="center"><small>${NOTICE}</small></div>
  </body></html>`;
}

function a4Html(invoice, clinic) {
  const { inv, org, status } = prepare(invoice, clinic);
  return `<!DOCTYPE html><html lang="uz"><head><meta charset="utf-8"><title>Kvitansiya ${inv.id}</title><style>
    @page { size: A4 portrait; margin: 15mm; }
    * { box-sizing: border-box; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font: 11pt/1.5 'Segoe UI', Roboto, Arial, sans-serif; color: #1e293b; background: #fff; padding: 16px; }
    header { display: flex; justify-content: space-between; gap: 20px; border-bottom: 3px solid #0891b2; padding-bottom: 14px; margin-bottom: 18px; }
    h1 { font-size: 17pt; color: #0891b2; } h2 { font-size: 13pt; } small { color: #64748b; }
    section { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin-bottom: 18px; }
    .row { display: flex; justify-content: space-between; gap: 16px; padding: 3px 0; } .row b { text-align: right; overflow-wrap: anywhere; }
    .total { border-top: 2px solid #0f172a; font-size: 14pt; color: #0891b2; margin-top: 4px; padding-top: 8px; }
    footer { display: flex; justify-content: space-between; margin-top: 50px; }
  </style></head><body>
    <header><div><h1>${org.name || 'Klinika'}</h1><small>${[org.address, org.phone].filter(Boolean).join(' &bull; ')}</small></div>
      <div style="text-align:right"><h2>TO'LOV KVITANSIYASI</h2><b>${inv.id}</b><br><small>${inv.date}</small></div></header>
    <section>${line('Bemor:', inv.patient)}${line('Karta ID:', inv.patientId)}${line('Shifokor:', inv.doctor)}${line('Muolaja:', inv.procedure)}${line("To'lov usuli:", inv.method)}${line('Holati:', status)}</section>
    ${totals(invoice)}
    <footer><span>Kassir imzosi: ________________</span><span>Bemor imzosi: ________________</span></footer>
    <p style="margin-top:30px"><small>${NOTICE}</small></p>
  </body></html>`;
}

/** format: 'thermal' (80 mm) or 'a4'. The same document is previewed and printed. */
export const buildReceiptHtml = (invoice, clinic, format = 'thermal') =>
  (format === 'a4' ? a4Html : thermalHtml)(invoice, clinic);
