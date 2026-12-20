import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../hooks/useAuth';
import { escapeHtml as e } from '../../utils/html';
import { formatPhone, patientAge } from '../../utils/formatters';
import styles from './PatientProfile.module.css';

/** Printable extract of what is recorded for the patient. */
export default function MedicalCardModal({ patient, chart, records, plan, formatDay, onClose }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const frameRef = useRef(null);
  const teeth = Object.values(chart).filter((tooth) => tooth.status !== 'healthy' || tooth.diagnosis || tooth.plan);
  const row = (cells, tag = 'td') => `<tr>${cells.map((c) => `<${tag}>${e(c || '—')}</${tag}>`).join('')}</tr>`;
  const table = (head, rows) =>
    rows.length ? `<table>${row(head, 'th')}${rows.map((r) => row(r)).join('')}</table>` : `<p>${e(t('medicalCard.empty'))}</p>`;

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${e(patient.name)}</title><style>
    @page { size: A4; margin: 15mm; }
    body { font: 11pt/1.5 'Segoe UI', Arial, sans-serif; color: #0f172a; background: #fff; margin: 0; padding: 16px; }
    h1 { font-size: 15pt; margin: 0; } h2 { font-size: 12pt; margin: 18px 0 6px; }
    header { border-bottom: 2px solid #0f172a; padding-bottom: 10px; }
    table { width: 100%; border-collapse: collapse; font-size: 10pt; }
    td, th { border: 1px solid #cbd5e1; padding: 5px 8px; text-align: left; vertical-align: top; }
    p { margin: 4px 0; } footer { margin-top: 50px; }
  </style></head><body>
    <header><div>${e(user?.clinic)}</div><h1>${e(t('medicalCard.title'))}</h1></header>
    <h2>${e(t('medicalCard.patient'))}</h2>
    ${table(
      [t('patientProfile.generalAnamnesis.fullName'), 'ID', t('patientProfile.phone'), t('patientProfile.generalAnamnesis.birthAndAge')],
      [[
        patient.name,
        patient.id,
        patient.phone && formatPhone(patient.phone),
        [patient.birthdate && formatDay(patient.birthdate), patientAge(patient) !== null && `${patientAge(patient)} ${t('patientProfile.yearsOld')}`].filter(Boolean).join(' · ')
      ]]
    )}
    <p><b>${e(t('patientProfile.generalAnamnesis.drugAllergy'))}:</b> ${e(patient.allergies || '—')}</p>
    <h2>${e(t('medicalCard.teeth'))}</h2>
    ${table(
      [t('medicalCard.tooth'), t('medicalCard.status'), t('medicalCard.diagnosis'), t('medicalCard.plan')],
      teeth.map((x) => [x.id, t(`odontogram.conditions.${x.status}`), x.diagnosis, x.plan])
    )}
    <h2>${e(t('medicalCard.records'))}</h2>
    ${table(
      [t('medicalCard.date'), t('medicalCard.tooth'), t('medicalCard.diagnosis'), t('medicalCard.treatment'), t('medicalCard.doctor')],
      records.map((r) => [formatDay(r.visitDate || r.createdAt), r.toothNumber, r.diagnosis, r.treatmentDone, r.doctor?.user?.name])
    )}
    <h2>${e(t('medicalCard.treatmentPlan'))}</h2>
    ${table([t('medicalCard.tooth'), t('medicalCard.treatment')], (plan?.items || []).map((i) => [i.tooth, i.title]))}
    <footer>${e(t('medicalCard.signature'))}: ____________________</footer>
  </body></html>`;

  return (
    <div className={styles.lightboxOverlay} onClick={onClose}>
      <div
        className={styles.receiptModalCard}
        style={{ maxWidth: '760px' }}
        role="dialog"
        aria-modal="true"
        aria-label={t('medicalCard.title')}
        onClick={(ev) => ev.stopPropagation()}
      >
        <iframe
          ref={frameRef}
          title={t('medicalCard.title')}
          srcDoc={html}
          style={{ width: '100%', height: '65vh', border: '1px solid var(--color-border)', borderRadius: '8px', background: '#fff' }}
        />
        <div style={{ display: 'flex', gap: '10px', marginTop: '14px' }}>
          <button
            type="button"
            className={styles.btnPrimary}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => frameRef.current?.contentWindow.print()}
          >
            {t('medicalCard.print')}
          </button>
          <button type="button" className={styles.btnSecondary} onClick={onClose}>{t('common.close')}</button>
        </div>
      </div>
    </div>
  );
}
