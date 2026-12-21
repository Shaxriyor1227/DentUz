import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import apiClient from '../../api/client';
import { useAuth } from '../../hooks/useAuth';
import TelegramReminders from './TelegramReminders';
import styles from './Settings.module.css';

const toForm = (user) => ({
  name: user?.clinicInfo?.name || user?.clinic || '',
  ownerName: user?.clinicInfo?.ownerName || '',
  phone: user?.clinicInfo?.phone || '',
  email: user?.clinicInfo?.email || '',
  workingHours: user?.clinicInfo?.workingHours || '',
  chairsCount: user?.chairsCount || 1,
  address: user?.clinicInfo?.address || ''
});

/** Clinic details. Only the owner may change them. */
export default function ClinicTab({ showToast }) {
  const { t } = useTranslation();
  const { user, hasRole, updateUser } = useAuth();
  const canEdit = hasRole('owner');
  const [form, setForm] = useState(() => toForm(user));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(toForm(user));
  }, [user?.clinicInfo]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form, name: form.name.trim(), chairsCount: Number(form.chairsCount) };
      const res = await apiClient.put(`/clinics/${user.clinicId}`, payload);
      const clinicInfo = { ...user.clinicInfo, ...res.data };
      updateUser({ clinic: clinicInfo.name, chairsCount: Number(clinicInfo.chairsCount) || 1, clinicInfo });
      showToast('success', t('settings.settingsSaved'), clinicInfo.name);
    } catch (err) {
      showToast('error', t('settings.notSaved'), err.message);
    } finally {
      setSaving(false);
    }
  };

  const fields = [
    { key: 'name', label: t('settings.clinicName'), required: true },
    { key: 'ownerName', label: t('settings.medicalDirectorFI') },
    { key: 'phone', label: t('settings.primaryPhone'), type: 'tel' },
    { key: 'email', label: t('settings.officialEmail'), type: 'email' },
    { key: 'workingHours', label: t('settings.workingHours') },
    { key: 'chairsCount', label: t('settings.dentalOperatoriesChairs'), type: 'number', min: 1, max: 50, required: true },
    { key: 'address', label: t('settings.physicalAddress') }
  ];

  return (
    <div className={styles.tabContent}>
      <div className={styles.tabHeader}>
        <div>
          <h2 className={styles.tabTitle}>{t('settings.practiceProfileCredentials')}</h2>
          {!canEdit && <p className={styles.tabSub}>{t('settings.ownerOnly')}</p>}
        </div>
      </div>
      <form onSubmit={handleSave} className={styles.formStack}>
        <div className={styles.card}>
          <div className={styles.formGrid2}>
            {fields.map(({ key, label, ...input }) => (
              <div key={key} className={styles.formGroup}>
                <label className={styles.formLabel} htmlFor={`clinic-${key}`}>{label}</label>
                <input
                  id={`clinic-${key}`}
                  className={styles.input}
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  readOnly={!canEdit}
                  {...input}
                />
              </div>
            ))}
          </div>
        </div>
        {canEdit && (
          <div className={styles.formActions}>
            <button type="submit" className={styles.btnPrimary} disabled={saving}>{t('settings.saveChanges')}</button>
          </div>
        )}
      </form>
      {hasRole(['owner', 'administrator']) && <TelegramReminders clinicId={user.clinicId} />}
    </div>
  );
}
