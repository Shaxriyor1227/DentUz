import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../hooks/useAuth';
import { usePageMeta } from '../../hooks/usePageMeta';
import Toast from '../../components/Toast/Toast';
import ClinicTab from './ClinicTab';
import TeamTab from './TeamTab';
import ServicesTab from './ServicesTab';
import SecurityTab from './SecurityTab';
import AuditTab from './AuditTab';
import styles from './Settings.module.css';

const TABS = [
  { id: 'clinic', icon: 'business', label: 'settings.practiceInfo', Content: ClinicTab },
  { id: 'team', icon: 'group', label: 'settings.staffRoles', Content: TeamTab },
  { id: 'services', icon: 'medical_services', label: 'settings.servicesPricing', Content: ServicesTab },
  { id: 'security', icon: 'shield', label: 'settings.security2fa', Content: SecurityTab },
  { id: 'audit', icon: 'manage_history', label: 'settings.auditLog', Content: AuditTab, managersOnly: true }
];

export default function Settings() {
  const { t } = useTranslation();
  const { hasRole } = useAuth();
  const [activeTab, setActiveTab] = useState('clinic');
  const [toast, setToast] = useState({ open: false, type: 'success', title: '', message: '' });

  usePageMeta(t('settings.practiceSettings'), t('settings.practiceSettings'));

  const showToast = (type, title, message) => setToast({ open: true, type, title, message });
  const tabs = TABS.filter((tab) => !tab.managersOnly || hasRole(['owner', 'administrator', 'superadmin']));
  const { Content } = tabs.find((tab) => tab.id === activeTab);

  return (
    <div className={styles.pageContainer}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>{t('settings.clinicSettings')}</h1>
      </div>
      <div className={styles.settingsLayout}>
        <nav className={styles.sideNav}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`${styles.navItem} ${activeTab === tab.id ? styles.navItemActive : ''}`}
              aria-current={activeTab === tab.id ? 'page' : undefined}
              onClick={() => setActiveTab(tab.id)}
            >
              <span className={`material-symbols-outlined ${styles.navIcon}`}>{tab.icon}</span>
              <span className={styles.navLabel}>{t(tab.label)}</span>
            </button>
          ))}
        </nav>
        <div className={styles.mainContent}>
          <Content showToast={showToast} />
        </div>
      </div>
      <Toast
        open={toast.open}
        type={toast.type}
        title={toast.title}
        message={toast.message}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
