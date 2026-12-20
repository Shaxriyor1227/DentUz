import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import apiClient from '../../api/client';
import styles from './Settings.module.css';

const EMPTY = { current: '', next: '', confirm: '' };

export default function SecurityTab({ showToast }) {
  const { t } = useTranslation();
  const [passwords, setPasswords] = useState(EMPTY);
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (passwords.next !== passwords.confirm) {
      setError(t('settings.newPasswordsDoNot'));
      return;
    }
    if (passwords.next.length < 8 || !/\p{L}/u.test(passwords.next) || !/\d/.test(passwords.next)) {
      setError(t('settings.passwordRules'));
      return;
    }
    setSaving(true);
    try {
      await apiClient.post('/auth/change-password', { currentPassword: passwords.current, newPassword: passwords.next });
      setPasswords(EMPTY);
      showToast('success', t('settings.passwordUpdated'), '');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const fields = [
    { key: 'current', label: t('settings.currentPassword'), autoComplete: 'current-password' },
    { key: 'next', label: t('settings.newPassword'), autoComplete: 'new-password' },
    { key: 'confirm', label: t('settings.confirmNewPassword'), autoComplete: 'new-password' }
  ];

  return (
    <div className={styles.tabContent}>
      <h2 className={styles.tabTitle}>{t('settings.changePassword')}</h2>
      <p className={styles.tabSub}>{t('settings.passwordRules')}</p>
      <div className={styles.card}>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 440 }}>
          {fields.map(({ key, label, autoComplete }) => (
            <div key={key} className={styles.formGroup}>
              <label className={styles.formLabel} htmlFor={`password-${key}`}>{label}</label>
              <input
                id={`password-${key}`}
                type={visible ? 'text' : 'password'}
                autoComplete={autoComplete}
                className={styles.input}
                value={passwords[key]}
                onChange={(e) => setPasswords({ ...passwords, [key]: e.target.value })}
                required
              />
            </div>
          ))}
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--color-text-secondary)' }}>
            <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
            {t('settings.showPasswords')}
          </label>
          {error && <div role="alert" style={{ color: 'var(--color-danger)', fontSize: 13 }}>{error}</div>}
          <div className={styles.formActions}>
            <button type="submit" className={styles.btnPrimary} disabled={saving}>
              {saving ? t('settings.updating') : t('settings.updatePassword')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
