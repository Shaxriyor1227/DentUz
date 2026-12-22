import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from '../../components/Modal/Modal';
import FileDrop from '../../components/FileDrop/FileDrop';
import { patientsApi } from '../../api/patientsApi';
import {
  ImportFileError,
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
  downloadPatientTemplate,
  parsePatientsExcel,
} from '../../utils/patientImportExcel';
import styles from './ImportPatientsModal.module.css';

const MAX_LISTED_ISSUES = 50;
const ACCEPT = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Pick an .xlsx file, preview what the server would do (dry run), then import. */
export default function ImportPatientsModal({ onClose, onImported }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [entries, setEntries] = useState([]);
  const [preview, setPreview] = useState(null);
  const [created, setCreated] = useState(null);
  const [file, setFile] = useState(null);

  const fileErrorMessage = (err) => {
    if (err instanceof ImportFileError) {
      return t(`patients.import.errors.${err.code}`, { ...err.details, size: MAX_IMPORT_FILE_BYTES / 1024 / 1024 });
    }
    return err.message;
  };

  const handleTemplate = async () => {
    setError('');
    try {
      await downloadPatientTemplate();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleFile = async (picked) => {
    setFile(picked);
    setError('');
    setPreview(null);
    setEntries([]);
    if (!picked) return;

    setBusy(true);
    try {
      const { entries: parsed, invalid } = await parsePatientsExcel(picked);
      if (parsed.length + invalid.length === 0) throw new ImportFileError('noRows');

      const result = parsed.length > 0
        ? await patientsApi.importMany(parsed.map((entry) => entry.data), { dryRun: true })
        : { created: 0, skipped: [], errors: [] };
      setEntries(parsed);
      setPreview({ ...result, invalid });
    } catch (err) {
      setError(fileErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await patientsApi.importMany(entries.map((entry) => entry.data));
      setCreated(result.created);
      onImported(result.created);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const issues = preview ? [
    ...preview.invalid.map(({ line, reason }) => ({
      line,
      text: reason === 'name'
        ? t('patients.import.issueNoName', { line })
        : t('patients.import.issueBirthdate', { line }),
    })),
    ...preview.errors.map(({ row, message }) => {
      const line = entries[row - 1].line;
      return { line, text: t('patients.import.issueServer', { line, message }) };
    }),
    ...preview.skipped.map(({ row, reason }) => {
      const line = entries[row - 1].line;
      return { line, text: t(reason === 'phone' ? 'patients.import.issuePhone' : 'patients.import.issueName', { line }) };
    }),
  ].sort((a, b) => a.line - b.line) : [];

  const problemCount = preview ? preview.invalid.length + preview.errors.length : 0;

  return (
    <Modal title={t('patients.import.title')} onClose={onClose} busy={busy} wide>
      {created !== null ? (
        <div className={styles.stack}>
          <p className={styles.success} role="status">
            <span className="material-symbols-outlined" aria-hidden="true">check_circle</span>
            {t('patients.import.done', { count: created })}
          </p>
          {preview && preview.skipped.length + problemCount > 0 && (
            <p className={styles.hint}>{t('patients.import.doneSkipped', { count: preview.skipped.length + problemCount })}</p>
          )}
          <div className={styles.actions}>
            <button type="button" className={styles.primaryBtn} onClick={onClose}>{t('common.close')}</button>
          </div>
        </div>
      ) : (
        <div className={styles.stack}>
          <p className={styles.hint}>{t('patients.import.intro', { max: MAX_IMPORT_ROWS })}</p>

          <button type="button" className={styles.secondaryBtn} onClick={handleTemplate} disabled={busy}>
            <span className="material-symbols-outlined" aria-hidden="true">download</span>
            {t('patients.import.downloadTemplate')}
          </button>

          <div className={styles.field}>
            <span id="patient-import-file-label" className={styles.label}>{t('patients.import.fileTitle')}</span>
            <FileDrop
              id="patient-import-file"
              labelledBy="patient-import-file-label"
              file={file}
              onChange={handleFile}
              accept={ACCEPT}
              hint={t('patients.import.fileHint', { size: MAX_IMPORT_FILE_BYTES / 1024 / 1024, max: MAX_IMPORT_ROWS })}
              disabled={busy}
            />
          </div>

          <div aria-live="polite">
            {busy && !preview && <p className={styles.hint}>{t('patients.import.checking')}</p>}
            {error && <p className={styles.error} role="alert">{error}</p>}
          </div>

          {preview && (
            <>
              <dl className={styles.counts}>
                <div className={styles.count}>
                  <dt>{t('patients.import.willAdd')}</dt>
                  <dd className={styles.countOk}>{preview.created}</dd>
                </div>
                <div className={styles.count}>
                  <dt>{t('patients.import.duplicates')}</dt>
                  <dd>{preview.skipped.length}</dd>
                </div>
                <div className={styles.count}>
                  <dt>{t('patients.import.problems')}</dt>
                  <dd className={problemCount > 0 ? styles.countBad : undefined}>{problemCount}</dd>
                </div>
              </dl>

              {issues.length > 0 && (
                <ul className={styles.issues} aria-label={t('patients.import.issuesLabel')}>
                  {issues.slice(0, MAX_LISTED_ISSUES).map((issue) => (
                    <li key={`${issue.line}-${issue.text}`}>{issue.text}</li>
                  ))}
                  {issues.length > MAX_LISTED_ISSUES && (
                    <li>{t('patients.import.moreIssues', { count: issues.length - MAX_LISTED_ISSUES })}</li>
                  )}
                </ul>
              )}

              {preview.created === 0 && <p className={styles.hint}>{t('patients.import.nothingToAdd')}</p>}
            </>
          )}

          <div className={styles.actions}>
            <button type="button" className={styles.secondaryBtn} onClick={onClose} disabled={busy}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={handleImport}
              disabled={busy || !preview || preview.created === 0}
            >
              {busy && preview ? t('patients.import.importing') : t('patients.import.importBtn', { count: preview?.created ?? 0 })}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
