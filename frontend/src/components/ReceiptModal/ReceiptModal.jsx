import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../hooks/useAuth';
import { buildReceiptHtml } from '../../utils/exportFinanceReceipt';
import styles from './ReceiptModal.module.css';

/** Preview and printing of the internal receipt of one invoice. */
export default function ReceiptModal({ invoice, onClose }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [format, setFormat] = useState('thermal');
  const frameRef = useRef(null);
  const clinic = { name: user?.clinic, address: user?.clinicInfo?.address, phone: user?.clinicInfo?.phone };

  const handlePrint = () => {
    const frame = frameRef.current?.contentWindow;
    if (!frame) return;
    frame.focus();
    frame.print();
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div
        className={styles.card}
        role="dialog"
        aria-modal="true"
        aria-label={t('finance.printViewReceipt')}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.header}>
          <strong>{t('finance.printViewReceipt')}</strong>
          <div className={styles.tabs}>
            {[['thermal', '80 mm'], ['a4', 'A4']].map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`${styles.tab} ${format === key ? styles.tabActive : ''}`}
                onClick={() => setFormat(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <iframe
          ref={frameRef}
          title={t('finance.printViewReceipt')}
          className={styles.frame}
          srcDoc={buildReceiptHtml(invoice, clinic, format)}
        />

        <div className={styles.actions}>
          <button type="button" className={styles.printBtn} onClick={handlePrint}>
            <span className="material-symbols-outlined">print</span>
            <span>{t('finance.printReceipt')}</span>
          </button>
          <button type="button" className={styles.closeBtn} onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>
  );
}
