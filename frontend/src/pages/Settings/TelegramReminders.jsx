import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import QRCode from 'qrcode';
import apiClient from '../../api/client';
import styles from './Settings.module.css';

/** Telegram sign-up link and QR code that patients use to receive appointment reminders. */
export default function TelegramReminders({ clinicId }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState('loading');
  const [link, setLink] = useState('');
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    apiClient
      .get(`/clinics/${clinicId}/telegram-link`)
      .then(async (res) => {
        if (cancelled) return;
        if (!res.data?.enabled) return setStatus('disabled');
        const dataUrl = await QRCode.toDataURL(res.data.link, { width: 512, margin: 2 });
        if (cancelled) return;
        setLink(res.data.link);
        setQr(dataUrl);
        setStatus('ready');
      })
      .catch(() => !cancelled && setStatus('error'));
    return () => {
      cancelled = true;
    };
  }, [clinicId]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={styles.card}>
      <div className={styles.cardSectionTitle}>
        <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>send</span>
        {t('settings.telegramTitle')}
      </div>
      {status === 'loading' && <p className={styles.tabSub}>{t('settings.telegramLoading')}</p>}
      {status === 'error' && <p className={styles.tabSub}>{t('settings.telegramLoadFailed')}</p>}
      {status === 'disabled' && <p className={styles.tabSub}>{t('settings.telegramDisabled')}</p>}
      {status === 'ready' && (
        <div className={styles.telegramBody}>
          <img className={styles.telegramQr} src={qr} alt={t('settings.telegramQrAlt')} width="160" height="160" />
          <div className={styles.telegramDetails}>
            <p className={styles.tabSub}>{t('settings.telegramDescription')}</p>
            <div className={styles.telegramLinkRow}>
              <input className={styles.input} value={link} readOnly aria-label={t('settings.telegramLinkLabel')} onFocus={(e) => e.target.select()} />
              <button type="button" className={styles.btnOutline} onClick={handleCopy}>
                {copied ? t('settings.copied') : t('settings.copy')}
              </button>
            </div>
            <a className={styles.btnOutline} href={qr} download="dentuz-telegram-qr.png">
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>download</span>
              {t('settings.telegramDownloadQr')}
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
