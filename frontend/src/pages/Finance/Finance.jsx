import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { financeApi } from '../../api/financeApi';
import { teamApi } from '../../api/teamApi';
import { patientsApi } from '../../api/patientsApi';
import { useAuth } from '../../context/AuthContext';
import StatCard from '../../components/StatCard/StatCard';
import StatusPill from '../../components/StatusPill/StatusPill';
import DataTable from '../../components/DataTable/DataTable';
import SkeletonLoader from '../../components/SkeletonLoader/SkeletonLoader';
import Toast from '../../components/Toast/Toast';
import { formatUZS, formatFinanceDate } from '../../utils/formatters';
import ReceiptModal from '../../components/ReceiptModal/ReceiptModal';
import { servicesApi } from '../../api/servicesApi';
import { usePageMeta } from '../../hooks/usePageMeta';
import styles from './Finance.module.css';

// Payment logos (Payme, Click, Uzcard, Humo, Cash)

function PaymeLogo({ size = 20, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} style={{ flexShrink: 0 }}>
      <rect width="28" height="28" rx="7" fill="#00CCCC" />
      <path d="M8.5 7.5C8.5 6.67157 9.17157 6 10 6H16C19.0376 6 21.5 8.46243 21.5 11.5C21.5 14.5376 19.0376 17 16 17H12.5V21C12.5 21.5523 12.0523 22 11.5 22H10C9.17157 22 8.5 21.3284 8.5 20.5V7.5Z" fill="#FFFFFF" />
      <circle cx="15.5" cy="11.5" r="2.5" fill="#00CCCC" />
    </svg>
  );
}

function ClickLogo({ size = 20, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} style={{ flexShrink: 0 }}>
      <rect width="28" height="28" rx="7" fill="#0073FF" />
      <circle cx="14" cy="14" r="8.5" stroke="#FFFFFF" strokeWidth="2.2" strokeDasharray="38 12" strokeLinecap="round" />
      <polygon points="12.5,8 18.5,14 12.5,20 14.5,14" fill="#FFFFFF" />
    </svg>
  );
}

function UzcardLogo({ size = 20, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} style={{ flexShrink: 0 }}>
      <rect width="28" height="28" rx="7" fill="#581C87" />
      <rect x="6" y="8" width="16" height="12" rx="2.5" stroke="#FFFFFF" strokeWidth="1.6" />
      <rect x="8.5" y="11.5" width="4" height="3" rx="0.6" fill="#FBBF24" />
      <line x1="6" y1="11" x2="22" y2="11" stroke="#FFFFFF" strokeWidth="1.2" strokeOpacity="0.35" />
      <circle cx="18" cy="15.5" r="1.8" fill="#C084FC" />
    </svg>
  );
}

function HumoLogo({ size = 20, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} style={{ flexShrink: 0 }}>
      <rect width="28" height="28" rx="7" fill="#D97706" />
      <path d="M7 17.5C10 17.5 13 15 15.5 11C17 14 19.5 16.5 21.5 16.5C18.5 20 10.5 20 7 17.5Z" fill="#FFFFFF" />
      <path d="M9.5 14C12 14 15 10.5 16.5 7C18 9.5 19.5 11 21 12C18 14.5 12.5 15.5 9.5 14Z" fill="#FEF3C7" />
    </svg>
  );
}

function CashLogo({ size = 20, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} style={{ flexShrink: 0 }}>
      <rect width="28" height="28" rx="7" fill="#059669" />
      <rect x="6" y="9" width="16" height="10" rx="2" stroke="#FFFFFF" strokeWidth="1.6" />
      <circle cx="14" cy="14" r="2.5" fill="#FFFFFF" />
      <circle cx="9" cy="14" r="1" fill="#A7F3D0" />
      <circle cx="19" cy="14" r="1" fill="#A7F3D0" />
    </svg>
  );
}

function getPaymentLogo(methodName, size = 18) {
  const norm = (methodName || '').toLowerCase();
  if (norm.includes('payme')) return <PaymeLogo size={size} />;
  if (norm.includes('click')) return <ClickLogo size={size} />;
  if (norm.includes('uzcard')) return <UzcardLogo size={size} />;
  if (norm.includes('humo')) return <HumoLogo size={size} />;
  if (norm.includes('naqd') || norm.includes('cash')) return <CashLogo size={size} />;
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
      <rect width="28" height="28" rx="7" fill="#475569" />
      <path d="M6 12L14 7L22 12H6Z" fill="#FFFFFF" />
      <line x1="9" y1="13" x2="9" y2="19" stroke="#FFFFFF" strokeWidth="1.6" />
      <line x1="14" y1="13" x2="14" y2="19" stroke="#FFFFFF" strokeWidth="1.6" />
      <line x1="19" y1="13" x2="19" y2="19" stroke="#FFFFFF" strokeWidth="1.6" />
      <rect x="6" y="19" width="16" height="2.5" fill="#FFFFFF" />
    </svg>
  );
}

const PERIOD_KEYS = { this_month: 'thisMonth', last_month: 'lastMonth', custom: 'customDate' };

export default function Finance() {
  const { t, i18n } = useTranslation();
  usePageMeta(t('finance.title') || 'Moliya va Hisob-kitob', "DentUz klinika moliya bo'limi: tushumlar, xarajatlar, invoyslar va to'lovlar hisoboti.");
  const { user, hasRole } = useAuth();
  // Administrators see the ledger; only the owner and the accountant take payments.
  const canCollect = hasRole(['owner', 'accountant']);
  const clinicName = user?.clinic;
  const [stats, setStats] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [clinicPatients, setClinicPatients] = useState([]);
  const [clinicDoctors, setClinicDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState('this_month');
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const [exporting, setExporting] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportDropdownRef = useRef(null);
  const [toast, setToast] = useState({ open: false, type: 'success', title: '', message: '' });
  const [showCollectModal, setShowCollectModal] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [activeReceipt, setActiveReceipt] = useState(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [services, setServices] = useState([]);
  const [paymentForm, setPaymentForm] = useState({
    patient: '',
    patientId: '',
    procedure: '',
    doctor: '',
    amount: '',
    method: 'Naqd',
    status: 'paid'
  });

  // Lists that help fill the payment form. Typing by hand still works without them.
  useEffect(() => {
    if (!canCollect) return undefined;
    let isMounted = true;
    Promise.allSettled([teamApi.getTeam(), patientsApi.getEvery(), servicesApi.getAll()]).then(([team, patients, list]) => {
      if (!isMounted) return;
      if (team.status === 'fulfilled') {
        setClinicDoctors(team.value.filter((m) => m.role === 'doctor' || m.doctorId));
      }
      if (patients.status === 'fulfilled') setClinicPatients(patients.value);
      if (list.status === 'fulfilled') setServices(list.value.filter((s) => s.isActive !== false));
    });
    return () => { isMounted = false; };
  }, [canCollect]);

  // Close export dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (exportDropdownRef.current && !exportDropdownRef.current.contains(e.target)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleExportExcel = async () => {
    if (!filteredInvoices || filteredInvoices.length === 0) {
      setToast({
        open: true,
        type: 'warning',
        title: t('finance.noRecordsToExport'),
        message: t('finance.noInvoicesFoundFor')
      });
      return;
    }
    const isEn = i18n.language === 'en';
    try {
      setExporting(true);
      setShowExportMenu(false);
      const { exportFinanceToExcel } = await import('../../utils/exportFinanceExcel');
      await exportFinanceToExcel(filteredInvoices, {
        activeTab,
        dateRange,
        stats,
        language: i18n.language,
        clinicName: clinicName
      });
      setToast({
        open: true,
        type: 'success',
        title: t('finance.financeLedgerExported'),
        message: isEn
          ? `${filteredInvoices.length} invoices saved in styled Excel (.xlsx) file.`
          : `${filteredInvoices.length} ta invoys ma'lumotlari to'liq Excel (.xlsx) jadvaliga yuklandi.`
      });
    } catch (err) {
      console.error(err);
      setToast({
        open: true,
        type: 'error',
        title: t('finance.exportFailed'),
        message: err.message || t('finance.failedToGenerateExcel')
      });
    } finally {
      setExporting(false);
    }
  };

  const handleExportCSV = async () => {
    if (!filteredInvoices || filteredInvoices.length === 0) {
      setToast({
        open: true,
        type: 'warning',
        title: t('finance.noRecordsToExport'),
        message: t('finance.noInvoicesFoundFor')
      });
      return;
    }
    const isEn = i18n.language === 'en';
    try {
      setShowExportMenu(false);
      const { exportFinanceToCSV } = await import('../../utils/exportFinanceExcel');
      exportFinanceToCSV(filteredInvoices, {
        activeTab,
        language: i18n.language
      });
      setToast({
        open: true,
        type: 'success',
        title: t('finance.csvExportCompleted'),
        message: isEn
          ? `${filteredInvoices.length} invoices exported to CSV format.`
          : `${filteredInvoices.length} ta invoys CSV formatida yuklab olindi.`
      });
    } catch (err) {
      setToast({ open: true, type: 'error', title: t('finance.exportFailed'), message: err.message });
    }
  };

  const handleExportPDF = async () => {
    if (!filteredInvoices || filteredInvoices.length === 0) return;
    try {
      setShowExportMenu(false);
      const { exportFinanceToPDF } = await import('../../utils/exportFinanceExcel');
      exportFinanceToPDF(filteredInvoices, { activeTab, dateRange, language: i18n.language, clinicName: clinicName });
    } catch (err) {
      setToast({ open: true, type: 'error', title: t('finance.exportFailed'), message: err.message });
    }
  };

  const handleExportWord = async () => {
    if (!filteredInvoices || filteredInvoices.length === 0) return;
    try {
      setShowExportMenu(false);
      const { exportFinanceToWord } = await import('../../utils/exportFinanceExcel');
      exportFinanceToWord(filteredInvoices, { activeTab, dateRange, language: i18n.language, clinicName: clinicName });
      setToast({
        open: true,
        type: 'success',
        title: t('finance.wordDocumentDownloaded'),
        message: t('finance.wordSaved', { count: filteredInvoices.length })
      });
    } catch (err) {
      setToast({ open: true, type: 'error', title: t('finance.exportFailed'), message: err.message });
    }
  };

  const handleOpenSettleModal = (inv) => {
    setSelectedInvoice(inv);
    setPaymentForm({
      patient: inv.patient,
      patientId: inv.patientId || '',
      procedure: inv.procedure || '',
      doctor: inv.doctor || '',
      amount: String(inv.debt),
      method: inv.method || 'Naqd',
      status: 'paid'
    });
    setShowCollectModal(true);
  };

  const handleOpenNewPaymentModal = () => {
    setSelectedInvoice(null);
    setPaymentForm({
      patient: '',
      patientId: '',
      procedure: '',
      doctor: clinicDoctors[0]?.name || '',
      amount: '',
      method: 'Naqd',
      status: 'paid'
    });
    setShowCollectModal(true);
  };

  const closeCollectModal = () => {
    setShowCollectModal(false);
    setSelectedInvoice(null);
  };

  const loadFinance = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [nextStats, nextInvoices] = await Promise.all([
        financeApi.getStats(dateRange),
        financeApi.getInvoices({ period: dateRange })
      ]);
      setStats(nextStats);
      setInvoices(nextInvoices);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [dateRange]);

  useEffect(() => {
    loadFinance();
  }, [loadFinance]);

  const handleCollectSubmit = async (e) => {
    e.preventDefault();
    const fail = (title, message) => setToast({ open: true, type: 'warning', title, message });
    const patientName = paymentForm.patient.trim();
    const amount = parseInt(String(paymentForm.amount).replace(/\D/g, ''), 10) || 0;

    if (!patientName) {
      fail(t('finance.missingPatient'), t('finance.pleaseEnterOrSelect'));
      return;
    }
    if (amount <= 0) {
      fail(t('finance.invalidAmount'), t('finance.paymentAmountMustBe'));
      return;
    }
    if (selectedInvoice && amount > selectedInvoice.debt) {
      fail(t('finance.invalidAmount'), t('finance.amountAboveDebt', { amount: formatUZS(selectedInvoice.debt) }));
      return;
    }
    if (selectedInvoice && !selectedInvoice.patientId && amount < selectedInvoice.debt) {
      fail(t('finance.invalidAmount'), t('finance.partialNeedsPatient'));
      return;
    }

    setSaving(true);
    try {
      if (!selectedInvoice) {
        await financeApi.createInvoice({
          patient: patientName,
          patientId: paymentForm.patientId || null,
          procedure: paymentForm.procedure.trim(),
          doctor: paymentForm.doctor,
          method: paymentForm.method,
          amount,
          status: paymentForm.status
        });
      } else if (selectedInvoice.patientId) {
        await financeApi.createPayment({
          invoiceId: selectedInvoice.id,
          patientId: selectedInvoice.patientId,
          amount,
          method: paymentForm.method
        });
      } else {
        await financeApi.updateStatus(selectedInvoice.id, 'paid', paymentForm.method);
      }
      closeCollectModal();
      setToast({
        open: true,
        type: 'success',
        title: !selectedInvoice && paymentForm.status === 'pending' ? t('finance.debtRecorded') : t('finance.paymentCollected'),
        message: `${patientName} • ${formatUZS(amount)} • ${paymentForm.method}`
      });
      await loadFinance();
    } catch (err) {
      setToast({ open: true, type: 'error', title: t('finance.paymentNotSaved'), message: err.message });
    } finally {
      setSaving(false);
    }
  };

  const countedInvoices = invoices.filter((inv) => inv.status !== 'cancelled');
  const averageInvoice = countedInvoices.length
    ? countedInvoices.reduce((sum, inv) => sum + inv.amount, 0) / countedInvoices.length
    : 0;

  const filteredInvoices = invoices.filter((item) => {
    if (!item) return false;
    if (activeTab === 'paid' && item.status !== 'paid') return false;
    if (activeTab === 'pending' && item.status !== 'pending' && item.status !== 'partial') return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const patientName = (item.patient || item.patientRecord?.name || '').toLowerCase();
      const invId = (item.id || '').toLowerCase();
      const doctorName = (item.doctor || '').toLowerCase();
      const proc = (item.procedure || '').toLowerCase();
      return (
        patientName.includes(q) ||
        invId.includes(q) ||
        doctorName.includes(q) ||
        proc.includes(q)
      );
    }
    return true;
  });

  const columns = [
    {
      title: t('finance.invoicesTable.colId'),
      key: 'id',
      nowrap: true,
      render: (val) => (
        <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: 'var(--color-cyan-hover)', transition: 'color 0.2s ease' }}>
          {val}
        </span>
      )
    },
    {
      title: t('finance.invoicesTable.colPatient'),
      key: 'patient',
      render: (val, row) => (
        <div>
          <div style={{ fontWeight: 600, color: 'var(--color-text-primary)', transition: 'color 0.2s ease' }}>
            {val || row?.patientRecord?.name || 'Noma\'lum bemor'}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
            ID: {row?.patientId || row?.patientRecord?.id || '—'}
          </div>
        </div>
      )
    },
    {
      title: t('finance.invoicesTable.colProc'),
      key: 'procedure',
      render: (val, row) => (
        <div>
          <div style={{ color: 'var(--color-text-primary)' }}>{val}</div>
          <div style={{ fontSize: '11px', color: 'var(--color-cyan-hover)' }}>{row.doctor}</div>
        </div>
      )
    },
    {
      title: t('finance.invoicesTable.colDate'),
      key: 'date',
      nowrap: true,
      render: (val) => (
        <span style={{ fontVariantNumeric: 'tabular-nums', fontSize: '12px', color: 'var(--color-text-secondary)' }}>
          {formatFinanceDate(val, i18n.language)}
        </span>
      )
    },
    {
      title: t('finance.invoicesTable.colMethod'),
      key: 'method',
      render: (val) => (
        <span className={styles.paymentMethodChip}>
          {getPaymentLogo(val, 16)}
          <span>{val}</span>
        </span>
      )
    },
    {
      title: t('finance.invoicesTable.colAmount'),
      key: 'amount',
      align: 'right',
      nowrap: true,
      render: (val) => (
        <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: 'var(--color-text-primary)' }}>
          {formatUZS(val)}
        </span>
      )
    },
    {
      title: t('finance.invoicesTable.colStatus'),
      key: 'status',
      render: (val) => <StatusPill status={val} />
    },
    {
      title: t('finance.actions'),
      key: 'actions',
      align: 'right',
      render: (_, row) => {
        if (canCollect && row.debt > 0) {
          return (
            <button
              type="button"
              className={styles.quickPayBtn}
              onClick={(e) => {
                e.stopPropagation();
                handleOpenSettleModal(row);
              }}
              title={t('finance.collectPayment')}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>
                payments
              </span>
              <span>{t('finance.pay')}</span>
            </button>
          );
        }
        return (
          <button
            type="button"
            className={styles.viewReceiptBtn}
            onClick={(e) => {
              e.stopPropagation();
              setActiveReceipt(row);
            }}
            title={t('finance.printViewReceipt')}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
              receipt_long
            </span>
          </button>
        );
      }
    }
  ];

  return (
    <div className={styles.pageContainer}>
      {/* 1. Header Section */}
      <div className={styles.headerRow}>
        <div>
          <div className={styles.titleArea}>
            <h1 className={styles.title}>{t('finance.title')}</h1>
            <span className={styles.badge}>{t('finance.mainLedger')}</span>
          </div>
          <p className={styles.subtitle}>
            {t('finance.subtitle')}
          </p>
        </div>

        {/* Date Range Selector */}
        <div className={styles.dateFilterGroup}>
          <button
            type="button"
            className={`${styles.dateFilterBtn} ${dateRange === 'this_month' ? styles.dateFilterBtnActive : ''}`}
            onClick={() => setDateRange('this_month')}
          >
            {t('finance.periods.thisMonth')}
          </button>
          <button
            type="button"
            className={`${styles.dateFilterBtn} ${dateRange === 'last_month' ? styles.dateFilterBtnActive : ''}`}
            onClick={() => setDateRange('last_month')}
          >
            {t('finance.periods.lastMonth')}
          </button>
          <button
            type="button"
            className={`${styles.dateFilterBtn} ${dateRange === 'custom' ? styles.dateFilterBtnActive : ''}`}
            onClick={() => setDateRange('custom')}
          >
            {t('finance.periods.customDate')}
          </button>
        </div>
      </div>

      {loadError && (
        <div className={styles.loadError} role="alert">
          <span>{loadError}</span>
          <button type="button" onClick={loadFinance}>{t('common.retry')}</button>
        </div>
      )}

      {/* 2. Top Row: 4 Key Stat Cards */}
      {loading ? (
        <SkeletonLoader type="stat" count={4} />
      ) : (
        <div className={styles.statsGrid}>
          <StatCard
            label={t('finance.stats.totalRevenue')}
            value={stats ? formatUZS(stats.monthlyRevenue, false) : '—'}
            unit={t('common.som')}
            subtext={t(`finance.periods.${PERIOD_KEYS[dateRange]}`)}
            isMono={true}
            icon="account_balance_wallet"
          />
          <StatCard
            label={t('finance.todayRevenue')}
            value={stats ? formatUZS(stats.todayRevenue, false) : '—'}
            unit={t('common.som')}
            isMono={true}
            icon="today"
          />
          <StatCard
            label={t('finance.stats.expectedPayments')}
            value={stats ? formatUZS(stats.pendingPayments, false) : '—'}
            unit={t('common.som')}
            subtext={stats ? t('finance.pendingInvoicesCount', { count: stats.pendingCount || 0 }) : ''}
            isMono={true}
            icon="pending_actions"
          />
          <StatCard
            label={t('finance.stats.averageCheck')}
            value={formatUZS(averageInvoice, false)}
            unit={t('common.som')}
            subtext={t('finance.invoicesCount', { count: countedInvoices.length })}
            isMono={true}
            icon="receipt_long"
          />
        </div>
      )}

      {/* 3. Sub-navigation tabs */}
      <div className={styles.tabsNav}>
        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === 'all' ? styles.tabBtnActive : ''}`}
          onClick={() => setActiveTab('all')}
        >
          {t('finance.paymentMethods.all')}
        </button>
        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === 'paid' ? styles.tabBtnActive : ''}`}
          onClick={() => setActiveTab('paid')}
        >
          {t('finance.paidInvoices')}
        </button>
        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === 'pending' ? styles.tabBtnActive : ''}`}
          onClick={() => setActiveTab('pending')}
        >
          {t('finance.pendingReceivables')}
        </button>
      </div>

      {/* 4. Table Toolbar */}
      <div className={styles.tableToolbar}>
        <div className={styles.searchBox}>
          <span className={`material-symbols-outlined ${styles.searchIcon}`}>search</span>
          <input
            type="text"
            className={styles.searchInput}
            placeholder={t('finance.searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className={styles.toolbarActions}>
          <div className={styles.exportGroup} ref={exportDropdownRef}>
            <button
              type="button"
              className={styles.exportBtn}
              onClick={handleExportExcel}
              disabled={exporting}
              title={t('finance.downloadAsExcelXlsx')}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '18px', color: 'var(--color-success)' }}>
                table_view
              </span>
              <span>
                {exporting
                  ? t('finance.exporting')
                  : t('finance.exportExcel')}
              </span>
            </button>
            <button
              type="button"
              className={styles.exportMenuTrigger}
              onClick={() => setShowExportMenu(!showExportMenu)}
              title={t('finance.moreExportFormats')}
              aria-label="Export options"
            >
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                arrow_drop_down
              </span>
            </button>

            {showExportMenu && (
              <div className={styles.exportMenu}>
                <button
                  type="button"
                  className={styles.exportMenuItem}
                  onClick={handleExportExcel}
                  disabled={exporting}
                >
                  <span className="material-symbols-outlined" style={{ color: 'var(--color-success)', fontSize: '24px' }}>
                    table_view
                  </span>
                  <div className={styles.menuItemContent}>
                    <div className={styles.menuItemTitle}>
                      Excel (.xlsx) <span className={styles.recommendedBadge}>{t('finance.recommended')}</span>
                    </div>
                    <div className={styles.menuItemDesc}>
                      {t('finance.fullLedgerKpiSummary')}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  className={styles.exportMenuItem}
                  onClick={handleExportPDF}
                >
                  <span className="material-symbols-outlined" style={{ color: 'var(--color-danger)', fontSize: '24px' }}>
                    picture_as_pdf
                  </span>
                  <div className={styles.menuItemContent}>
                    <div className={styles.menuItemTitle}>PDF (.pdf)</div>
                    <div className={styles.menuItemDesc}>
                      {t('finance.printableFinancialReportWith')}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  className={styles.exportMenuItem}
                  onClick={handleExportWord}
                >
                  <span className="material-symbols-outlined" style={{ color: 'var(--color-info)', fontSize: '24px' }}>
                    article
                  </span>
                  <div className={styles.menuItemContent}>
                    <div className={styles.menuItemTitle}>Word (.doc)</div>
                    <div className={styles.menuItemDesc}>
                      {t('finance.editableFinancialLedgerFor')}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  className={styles.exportMenuItem}
                  onClick={handleExportCSV}
                >
                  <span className="material-symbols-outlined" style={{ color: 'var(--color-text-muted)', fontSize: '24px' }}>
                    description
                  </span>
                  <div className={styles.menuItemContent}>
                    <div className={styles.menuItemTitle}>CSV (.csv)</div>
                    <div className={styles.menuItemDesc}>
                      {t('finance.standardRawTabularData')}
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>

          {canCollect && (
            <button type="button" className={styles.collectBtn} onClick={handleOpenNewPaymentModal}>
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                add
              </span>
              <span>{t('finance.collectPayment_1')}</span>
            </button>
          )}
        </div>
      </div>

      {/* 5. Invoices Table (Desktop) & Mobile Cards (Phone) */}
      {loading ? (
        <SkeletonLoader type="table" count={6} />
      ) : (
        <>
          {/* Desktop Table View */}
          <div className={styles.desktopTableView}>
            <DataTable columns={columns} data={filteredInvoices} />
          </div>

          {/* Mobile Card List View (Thumb-Friendly Progressive Disclosure) */}
          <div className={styles.mobileCardList}>
            {filteredInvoices.length === 0 ? (
              <div className={styles.mobileEmptyState}>
                {t('finance.noInvoicesFound')}
              </div>
            ) : (
              filteredInvoices.map((inv) => (
                <div key={inv.id} className={styles.mobileInvoiceCard}>
                  <div className={styles.mobileCardHeader}>
                    <div className={styles.mobilePatientNameGroup}>
                      <span className={styles.mobilePatientName}>{inv.patient}</span>
                      <span className={styles.mobileInvoiceId}>#{inv.id}</span>
                    </div>
                    <StatusPill status={inv.status} />
                  </div>

                  <div className={styles.mobileCardBody}>
                    <div className={styles.mobileProcedureLine}>
                      <span className="material-symbols-outlined" style={{ fontSize: '15px', color: 'var(--color-cyan)' }}>
                        medical_services
                      </span>
                      <span>{inv.procedure}</span>
                      {inv.doctor && <span className={styles.mobileDoctorText}>• {inv.doctor}</span>}
                    </div>
                    <div className={styles.mobileDateLine}>
                      <span className="material-symbols-outlined" style={{ fontSize: '14px', color: 'var(--color-text-secondary)' }}>
                        schedule
                      </span>
                      <span>{formatFinanceDate(inv.date, i18n.language)}</span>
                      <span className={styles.mobilePaymentMethod}>
                        {getPaymentLogo(inv.method, 14)}
                        <span>{inv.method}</span>
                      </span>
                    </div>
                  </div>

                  <div className={styles.mobileCardFooter}>
                    <div className={styles.mobileAmount}>
                      {formatUZS(inv.amount)}
                    </div>
                    <div className={styles.mobileActions}>
                      <button
                        type="button"
                        className={styles.mobileReceiptBtn}
                        onClick={() => setActiveReceipt(inv)}
                        title="Chek chiqarish"
                        aria-label="Chek chiqarish"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                          receipt_long
                        </span>
                      </button>
                      {canCollect && inv.debt > 0 && (
                        <button
                          type="button"
                          className={styles.mobilePayBtn}
                          onClick={() => handleOpenSettleModal(inv)}
                        >
                          {t('finance.pay')}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {/* Apple-Inspired Payment Sheet Dialog */}
      {showCollectModal && (
        <div className={styles.modalOverlay} onClick={closeCollectModal}>
          <div className={styles.appleModalCard} onClick={(e) => e.stopPropagation()}>
            {/* Apple Modal Header */}
            <div className={styles.appleModalHeader}>
              <div className={styles.appleModalHeaderLeft}>
                <div className={styles.appleIconSquircle}>
                  <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>
                    account_balance_wallet
                  </span>
                </div>
                <div className={styles.appleModalTitleGroup}>
                  <div className={styles.appleModalTitle}>
                    <span>
                      {selectedInvoice
                        ? t('finance.settlePayment')
                        : t('finance.collectPayment_1')}
                    </span>
                    {selectedInvoice && (
                      <span className={styles.appleInvoiceBadge}>
                        #{selectedInvoice.id}
                      </span>
                    )}
                  </div>
                  <div className={styles.appleModalSub}>
                    {selectedInvoice
                      ? (i18n.language === 'en'
                          ? `Confirm settlement for ${selectedInvoice.patient}`
                          : `${selectedInvoice.patient} hisobi bo'yicha to'lovni tasdiqlash`)
                      : t('finance.collectProcedurePaymentCreate')}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className={styles.appleCloseBtn}
                onClick={closeCollectModal}
                aria-label="Close"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>close</span>
              </button>
            </div>

            <form onSubmit={handleCollectSubmit} className={styles.appleForm}>
              {/* Context: Patient & Treatment */}
              {selectedInvoice ? (
                <div className={styles.applePatientCard}>
                  <div className={styles.applePatientAvatar}>
                    {paymentForm.patient?.charAt(0) || 'P'}
                  </div>
                  <div className={styles.applePatientInfo}>
                    <div className={styles.applePatientName}>
                      <span>{paymentForm.patient}</span>
                      {paymentForm.patientId && <span className={styles.applePatientId}>ID: {paymentForm.patientId}</span>}
                    </div>
                    <div className={styles.applePatientMeta}>
                      <span className="material-symbols-outlined" style={{ fontSize: '14px', verticalAlign: 'text-bottom' }}>
                        dentistry
                      </span>
                      <span>{paymentForm.procedure}</span>
                      <span className={styles.appleMetaDivider}>•</span>
                      <span>{paymentForm.doctor}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div className={styles.formGroup}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <label className={styles.appleMethodLabel}>
                        {t('finance.patientName') || "Bemor (To'lovchi)"}
                      </label>
                      {clinicPatients.length > 0 && (
                        <span style={{ fontSize: '11px', color: 'var(--color-cyan-hover)', fontWeight: 600 }}>
                          {clinicPatients.length} ta ro'yxatdagi bemor
                        </span>
                      )}
                    </div>
                    <div style={{ position: 'relative' }}>
                      <input
                        type="text"
                        list="finance-patients-datalist"
                        className={styles.formInput}
                        placeholder={t('finance.eGAnvarQosimov')}
                        value={paymentForm.patient}
                        onChange={(e) => {
                          const val = e.target.value;
                          const found = clinicPatients.find(p => `${p.name} (${p.id})` === val);
                          setPaymentForm((prev) => ({
                            ...prev,
                            patient: found ? found.name : val,
                            patientId: found ? found.id : ''
                          }));
                        }}
                        required
                      />
                      <datalist id="finance-patients-datalist">
                        {clinicPatients.map((p) => (
                          <option key={p.id} value={`${p.name} (${p.id})`}>
                            {p.phone || ''}
                          </option>
                        ))}
                      </datalist>
                    </div>
                    {paymentForm.patientId && (
                      <div style={{ fontSize: '11.5px', color: 'var(--color-text-secondary)', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span className="material-symbols-outlined" style={{ fontSize: '14px', color: 'var(--color-success)' }}>check_circle</span>
                        <span>Klinika bemori: <strong>{paymentForm.patientId}</strong></span>
                      </div>
                    )}
                  </div>
                  <div className={styles.formRow}>
                    <div className={styles.formGroup}>
                      <label className={styles.appleMethodLabel}>
                        {t('finance.procedure')}
                      </label>
                      <input
                        type="text"
                        list="finance-services-datalist"
                        className={styles.formInput}
                        value={paymentForm.procedure}
                        onChange={(e) => {
                          const procedure = e.target.value;
                          const service = services.find((s) => s.name === procedure);
                          setPaymentForm((prev) => ({
                            ...prev,
                            procedure,
                            amount: service && !prev.amount ? String(service.price) : prev.amount
                          }));
                        }}
                        required
                      />
                      <datalist id="finance-services-datalist">
                        {services.map((s) => (
                          <option key={s.id} value={s.name}>{formatUZS(s.price)}</option>
                        ))}
                      </datalist>
                    </div>
                    <div className={styles.formGroup}>
                      <label className={styles.appleMethodLabel}>
                        {t('finance.doctor')}
                      </label>
                      <select
                        className={styles.formSelect}
                        value={paymentForm.doctor}
                        onChange={(e) => setPaymentForm((prev) => ({ ...prev, doctor: e.target.value }))}
                      >
                        <option value="">—</option>
                        {clinicDoctors.map((doc) => (
                          <option key={doc.id} value={doc.name}>
                            {doc.name}{doc.title ? ` (${doc.title})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Payment Status Segmented Control */}
                  <div className={styles.formGroup} style={{ marginTop: '2px' }}>
                    <label className={styles.appleMethodLabel}>
                      {t('finance.status') || "To'lov holati"}
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <button
                        type="button"
                        className={`${styles.appleSegmentBtn} ${paymentForm.status === 'paid' ? styles.appleSegmentBtnActive : ''}`}
                        onClick={() => setPaymentForm((prev) => ({ ...prev, status: 'paid' }))}
                        style={paymentForm.status === 'paid' ? { borderColor: 'rgba(16, 185, 129, 0.45)', background: 'rgba(16, 185, 129, 0.12)' } : {}}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '18px', color: 'var(--color-success)' }}>
                          check_circle
                        </span>
                        <span className={styles.appleSegmentLabel} style={paymentForm.status === 'paid' ? { color: 'var(--color-success)', fontWeight: 700 } : {}}>
                          {t('finance.paid')}
                        </span>
                      </button>
                      <button
                        type="button"
                        className={`${styles.appleSegmentBtn} ${paymentForm.status === 'pending' ? styles.appleSegmentBtnActive : ''}`}
                        onClick={() => setPaymentForm((prev) => ({ ...prev, status: 'pending' }))}
                        style={paymentForm.status === 'pending' ? { borderColor: 'rgba(245, 158, 11, 0.45)', background: 'rgba(245, 158, 11, 0.12)' } : {}}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '18px', color: 'var(--color-warning)' }}>
                          hourglass_empty
                        </span>
                        <span className={styles.appleSegmentLabel} style={paymentForm.status === 'pending' ? { color: 'var(--color-warning)', fontWeight: 700 } : {}}>
                          {t('finance.recordAsDebt')}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Apple Hero Amount Display */}
              <div className={styles.appleHeroAmountBox}>
                <div className={styles.appleAmountHeader}>
                  <span className={styles.appleAmountLabel}>
                    {t('finance.amountToPay')}
                  </span>
                  <span className={styles.appleAmountHeaderTotal}>
                    {selectedInvoice ? formatUZS(selectedInvoice.debt) : formatUZS(Number(paymentForm.amount) || 0)}
                  </span>
                </div>

                <div className={styles.appleAmountInputWrap}>
                  <input
                    type="text"
                    className={styles.appleAmountInput}
                    value={paymentForm.amount ? formatUZS(paymentForm.amount, false) : ''}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/\D/g, '');
                      setPaymentForm((prev) => ({ ...prev, amount: raw }));
                    }}
                    placeholder="0"
                    required
                  />
                  <span className={styles.appleCurrencyTag}>UZS</span>
                </div>

                {/* Smart Proportional Apple Chips */}
                <div className={styles.appleChipsRow}>
                  {selectedInvoice ? (
                    [
                      {
                        key: 'full',
                        percent: '100%',
                        label: t('finance.full'),
                        amount: String(selectedInvoice.debt)
                      },
                      {
                        key: 'half',
                        percent: '50%',
                        label: t('finance.half'),
                        amount: String(Math.round(selectedInvoice.debt * 0.5))
                      },
                      {
                        key: 'advance',
                        percent: '30%',
                        label: t('finance.advance'),
                        amount: String(Math.round(selectedInvoice.debt * 0.3))
                      }
                    ].map((chip) => (
                      <button
                        key={chip.key}
                        type="button"
                        className={`${styles.appleChip} ${paymentForm.amount === chip.amount ? styles.appleChipActive : ''}`}
                        onClick={() => setPaymentForm((prev) => ({ ...prev, amount: chip.amount }))}
                      >
                        <strong className={styles.appleChipPercent}>{chip.percent}</strong>
                        <span className={styles.appleChipLabel}>{chip.label}</span>
                      </button>
                    ))
                  ) : (
                    ['300000', '500000', '1000000', '2000000'].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        className={`${styles.appleChip} ${paymentForm.amount === amt ? styles.appleChipActive : ''}`}
                        onClick={() => setPaymentForm((prev) => ({ ...prev, amount: amt }))}
                      >
                        {formatUZS(Number(amt))}
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Apple Segmented Payment Method Control */}
              <div className={styles.appleMethodSection}>
                <div className={styles.appleMethodLabel}>
                  {t('finance.paymentMethod')}
                </div>
                <div className={styles.appleSegmentGrid}>
                  {[
                    { key: 'Payme', label: 'Payme', icon: <PaymeLogo size={22} /> },
                    { key: 'Click', label: 'Click', icon: <ClickLogo size={22} /> },
                    { key: 'Uzcard', label: 'Uzcard', icon: <UzcardLogo size={22} /> },
                    { key: 'Humo', label: 'Humo', icon: <HumoLogo size={22} /> },
                    { key: 'Naqd', label: t('finance.cash'), icon: <CashLogo size={22} /> },
                    { key: 'Bank', label: t('finance.bankTransfer'), icon: getPaymentLogo('Bank', 22) }
                  ].map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      className={`${styles.appleSegmentBtn} ${paymentForm.method === m.key ? styles.appleSegmentBtnActive : ''}`}
                      onClick={() => setPaymentForm((prev) => ({ ...prev, method: m.key }))}
                    >
                      {m.icon}
                      <span className={styles.appleSegmentLabel}>{m.label}</span>
                      {paymentForm.method === m.key && (
                        <span className={styles.appleSegmentDot} />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.appleCashNoticeStrip}>
                <span className="material-symbols-outlined" style={{ fontSize: '18px', color: 'var(--color-success)' }}>
                  info
                </span>
                <span>{t('finance.paymentIsRecordedOnly')}</span>
              </div>

              {/* Apple Primary CTA Button */}
              <button
                type="submit"
                className={styles.applePrimaryBtn}
                disabled={saving}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '19px' }}>
                  lock
                </span>
                <span>
                  {selectedInvoice
                    ? t('finance.confirmSettlement')
                    : t('finance.confirmPayment')}
                  {' '}• {formatUZS(Number(paymentForm.amount) || 0)}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {activeReceipt && <ReceiptModal invoice={activeReceipt} onClose={() => setActiveReceipt(null)} />}

      {/* Toast Notification */}
      <Toast
        open={toast.open}
        title={toast.title}
        message={toast.message}
        type={toast.type}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
