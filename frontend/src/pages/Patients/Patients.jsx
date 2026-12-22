import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FixedSizeList as List } from 'react-window';
import { patientsApi } from '../../api/patientsApi';
import { useDebounce } from '../../hooks/useDebounce';
import SkeletonLoader from '../../components/SkeletonLoader/SkeletonLoader';
import Toast from '../../components/Toast/Toast';
import ImportPatientsModal from './ImportPatientsModal';
import { downloadText } from '../../utils/downloadHelper';
import { formatPhoneInput, formatPhone, normalizePhone, hasAllergies, formatIsoDay, formatUZS } from '../../utils/formatters';
import { useAuth } from '../../hooks/useAuth';
import { usePageMeta } from '../../hooks/usePageMeta';
import styles from './Patients.module.css';

const PAGE_SIZE = 100;

export default function Patients() {
  const { t, i18n } = useTranslation();
  usePageMeta(t('nav.patients') || 'Bemorlar Bazasi', "DentUz elektron ambulatoriya kartochkalari va stomatologik bemorlar bazasi.");
  const navigate = useNavigate();
  const { user, hasRole } = useAuth();
  const canEdit = !hasRole('nurse');
  const canImport = hasRole(['owner', 'doctor', 'administrator', 'receptionist']);
  const [patients, setPatients] = useState([]);
  const [foundCount, setFoundCount] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const requestRef = useRef(0);
  const [counts, setCounts] = useState({
    all: 0,
    today: 0,
    scheduled: 0,
    debtor: 0
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [toast, setToast] = useState({
    open: false,
    type: 'success',
    title: '',
    message: ''
  });
  const [newPatient, setNewPatient] = useState({
    name: '',
    phone: '+998 ',
    allergies: '',
    notes: ''
  });
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportDropdownRef = useRef(null);

  const debouncedSearch = useDebounce(search, 250);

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

  const fetchPatients = useCallback(async () => {
    const requestId = ++requestRef.current;
    setLoading(true);
    try {
      const res = await patientsApi.getAll({ search: debouncedSearch, filter, page: 1, pageSize: PAGE_SIZE });
      if (requestId !== requestRef.current) return;
      setPatients(res.items);
      setFoundCount(res.total);
      setCounts(res.counts);
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setToast({ open: true, type: 'error', title: t('patients.notLoaded'), message: err.message });
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [debouncedSearch, filter, t]);

  const loadMore = async () => {
    const requestId = requestRef.current;
    setLoadingMore(true);
    try {
      const page = Math.floor(patients.length / PAGE_SIZE) + 1;
      const res = await patientsApi.getAll({ search: debouncedSearch, filter, page, pageSize: PAGE_SIZE });
      if (requestId !== requestRef.current) return;
      setPatients((prev) => {
        const known = new Set(prev.map((p) => p.id));
        return [...prev, ...res.items.filter((p) => !known.has(p.id))];
      });
    } catch (err) {
      setToast({ open: true, type: 'error', title: t('patients.notLoaded'), message: err.message });
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    fetchPatients();
  }, [fetchPatients]);

  const handleRowClick = (patient) => {
    const cleanId = patient.id.replace('P-', '');
    navigate(`/patients/${cleanId}`);
  };

  // Exports cover every matching patient, not only the loaded rows.
  const fetchAllForExport = () => patientsApi.getEvery({ search: debouncedSearch, filter });

  const handleExportExcel = async () => {
    if (!patients || patients.length === 0) {
      setToast({
        open: true,
        type: 'warning',
        title: 'Eksport qilib bo\'lmadi',
        message: 'Eksport qilish uchun jadvalda bemorlar topilmadi.'
      });
      return;
    }
    const isEn = i18n.language === 'en';
    try {
      setExporting(true);
      setShowExportMenu(false);
      const allPatients = await fetchAllForExport();
      const { exportPatientsToExcel } = await import('../../utils/exportPatientsExcel');
      await exportPatientsToExcel(allPatients, {
        filter,
        language: i18n.language,
        clinicName: user?.clinic
      });
      setToast({
        open: true,
        type: 'success',
        title: t('patients.excelExportSuccessful'),
        message: isEn
          ? `${allPatients.length} patient records exported with full styles and formatting.`
          : `${allPatients.length} ta bemor ma'lumotlari to'liq Excel (.xlsx) jadvaliga yuklandi.`
      });
    } catch (err) {
      console.error('Export Excel error:', err);
      setToast({
        open: true,
        type: 'error',
        title: t('patients.exportFailed'),
        message: err.message || t('patients.couldNotExportExcel')
      });
    } finally {
      setExporting(false);
    }
  };

  const handleExportCSV = async () => {
    if (!patients || patients.length === 0) {
      setToast({
        open: true,
        type: 'warning',
        title: 'Eksport qilib bo\'lmadi',
        message: 'Eksport qilish uchun jadvalda bemorlar topilmadi.'
      });
      return;
    }
    const isEn = i18n.language === 'en';
    setShowExportMenu(false);
    let allPatients;
    try {
      allPatients = await fetchAllForExport();
    } catch (err) {
      setToast({ open: true, type: 'error', title: t('patients.exportFailed'), message: err.message });
      return;
    }
    const headers = isEn
      ? ['ID', 'Patient Name', 'Phone', 'Last Visit', 'Next Appointment', 'Balance (UZS)', 'Status']
      : ['ID', 'Bemor F.I.SH', 'Telefon', 'Oxirgi Tashrif', 'Keyingi Qabul', 'Balans (UZS)', 'Holati'];

    const rows = allPatients.map((p) => {
      const balanceNum = Number(p.balance) || 0;
      const statusText = balanceNum < 0
        ? t('patients.hasDebt')
        : t('patients.settled');
      return [
        `"${p.id || ''}"`,
        `"${(p.name || '').replace(/"/g, '""')}"`,
        `"${p.phone || ''}"`,
        `"${(p.lastVisit || '') + (p.lastProcedure ? ' - ' + p.lastProcedure : '')}"`,
        `"${p.nextVisit || t('patients.notScheduled')}"`,
        balanceNum,
        `"${statusText}"`
      ];
    });

    const csvContent = '\uFEFFsep=,\r\n' + [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
    const filterSuffix = filter !== 'all' ? `_${filter}` : '';
    downloadText(csvContent, `DentUz_Bemorlar${filterSuffix}_${new Date().toISOString().slice(0, 10)}.csv`);

    setToast({
      open: true,
      type: 'success',
      title: t('patients.exportCompleted'),
      message: isEn
        ? `${allPatients.length} patient records exported to CSV.`
        : `${allPatients.length} ta bemor ma'lumotlari CSV fayliga yuklab olindi.`
    });
  };

  const handleExportPDF = async () => {
    if (!patients || patients.length === 0) return;
    try {
      setShowExportMenu(false);
      const allPatients = await fetchAllForExport();
      const { exportPatientsToPDF } = await import('../../utils/exportPatientsDocuments');
      exportPatientsToPDF(allPatients, { filter, language: i18n.language, clinicName: user?.clinic });
    } catch (err) {
      setToast({ open: true, type: 'error', title: t('patients.exportFailed'), message: err.message });
    }
  };

  const handleExportWord = async () => {
    if (!patients || patients.length === 0) return;
    try {
      setShowExportMenu(false);
      const allPatients = await fetchAllForExport();
      const { exportPatientsToWord } = await import('../../utils/exportPatientsDocuments');
      exportPatientsToWord(allPatients, { filter, language: i18n.language, clinicName: user?.clinic });
      setToast({
        open: true,
        type: 'success',
        title: t('patients.wordDocumentDownloaded'),
        message: t('patients.wordSaved', { count: allPatients.length })
      });
    } catch (err) {
      setToast({ open: true, type: 'error', title: t('patients.exportFailed'), message: err.message });
    }
  };

  const handleAddPatient = async (e) => {
    e.preventDefault();
    if (!newPatient.name.trim()) return;
    setSaving(true);
    try {
      const created = await patientsApi.create({
        ...newPatient,
        name: newPatient.name.trim(),
        phone: normalizePhone(newPatient.phone)
      });
      setShowAddModal(false);
      setNewPatient({ name: '', phone: '+998 ', allergies: '', notes: '' });
      handleRowClick(created);
    } catch (err) {
      setToast({ open: true, type: 'error', title: t('patients.notSaved'), message: err.message });
    } finally {
      setSaving(false);
    }
  };

  const showDate = (value) => formatIsoDay(value, i18n.language);

  // Virtual row renderer for react-window
  const Row = ({ index, style }) => {
    const p = patients[index];
    if (!p) return null;

    const initials = p.name
      ? p.name
          .split(' ')
          .map((n) => n[0])
          .join('')
          .toUpperCase()
      : 'P';

    const rawNext = p.nextVisit;
    const hasNextFromApt = p.appointments && p.appointments.length > 0;
    const firstApt = hasNextFromApt ? p.appointments[0] : null;
    const displayNext = (rawNext && rawNext !== 'Rejalashtirilmagan')
      ? showDate(rawNext)
      : (firstApt ? `${showDate(firstApt.date) || ''} • ${firstApt.time || ''}`.trim() : null);

    const isUnscheduled = !displayNext || displayNext === 'Rejalashtirilmagan';

    const balNum = Number(p.balance) || 0;
    const isDebt = balNum < 0 || (p.status === 'debtor' && balNum !== 0);

    return (
      <div
        style={style}
        className={styles.virtualRow}
        onClick={() => handleRowClick(p)}
        role="button"
        tabIndex={0}
      >
        <div className={styles.patientCell}>
          <div className={styles.avatarBox}>
            {initials}
          </div>
          <div className={styles.patientInfo}>
            <div className={styles.patientNameRow}>
              <span className={styles.patientName}>{p.name}</span>
              <span className={styles.patientIdBadge}>{p.id}</span>
            </div>
            <span className={styles.patientSubDetail}>
              {hasAllergies(p)
                ? <span style={{ color: 'var(--color-warning, #F59E0B)', fontWeight: 500 }}>⚠️ {p.allergies}</span>
                : <span style={{ color: 'var(--color-text-muted)' }}>{t('patients.noAllergies')}</span>
              }
            </span>
          </div>
        </div>

        <div className={styles.phoneCell}>{formatPhone(p.phone)}</div>

        <div className={styles.visitCell}>
          <span className={styles.visitDate}>{showDate(p.lastVisit)}</span>
          <span className={styles.visitProc}>{p.lastProcedure}</span>
        </div>

        <div>
          {!isUnscheduled ? (
            <div className={styles.nextVisitBadge}>
              <span className={styles.nextVisitDot} />
              <span>{displayNext}</span>
            </div>
          ) : (
            <span className={styles.noVisitText}>
              {t('patients.notScheduled', 'Rejalashtirilmagan')}
            </span>
          )}
        </div>

        <div className={styles.balanceCell}>
          {isDebt ? (
            <span className={styles.debtBadge}>
              <span className={styles.debtBadgeDot} />
              <span>{formatUZS(-Math.abs(balNum))}</span>
            </span>
          ) : balNum > 0 ? (
            <span className={styles.paidBadge} style={{ color: 'var(--color-cyan)', borderColor: 'rgba(6, 182, 212, 0.3)' }}>
              <span>+{formatUZS(balNum)}</span>
            </span>
          ) : (
            <span className={styles.noBalance}>—</span>
          )}
        </div>

        <div className={styles.actionsCell}>
          <button
            type="button"
            className={styles.actionIconBtn}
            title={t('common.details')}
            onClick={(e) => {
              e.stopPropagation();
              handleRowClick(p);
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              chevron_right
            </span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className={styles.pageContainer}>
      {/* Page Header */}
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.title}>{t('patients.title')}</h1>
          <p className={styles.subtitle}>
            {debouncedSearch || filter !== 'all' ? (
              <span>
                {t('patients.foundCount', 'Topildi')}:{' '}
                <strong style={{ color: 'var(--color-cyan)' }}>{foundCount} ta</strong> bemor{' '}
                <span style={{ opacity: 0.7 }}>(jami {counts.all} tadan)</span>
              </span>
            ) : (
              t('patients.subtitle', { count: counts.all })
            )}
          </p>
        </div>

        <div className={styles.actionGroup}>
          <div className={styles.exportGroup} ref={exportDropdownRef}>
            <button
              type="button"
              className={styles.exportBtn}
              onClick={handleExportExcel}
              disabled={exporting}
              title={t('patients.downloadAsExcelXlsx')}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '18px', color: '#10B981' }}>
                table_view
              </span>
              <span>
                {exporting
                  ? t('patients.exporting')
                  : t('patients.exportExcel', 'Eksport (Excel)')}
              </span>
            </button>
            <button
              type="button"
              className={styles.exportMenuTrigger}
              onClick={() => setShowExportMenu(!showExportMenu)}
              title={t('patients.moreExportFormats')}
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
                  <span className="material-symbols-outlined" style={{ color: '#10B981', fontSize: '24px' }}>
                    table_view
                  </span>
                  <div className={styles.menuItemContent}>
                    <div className={styles.menuItemTitle}>
                      Excel (.xlsx) <span className={styles.recommendedBadge}>{t('patients.recommended')}</span>
                    </div>
                    <div className={styles.menuItemDesc}>
                      {t('patients.styledTableAutoColumn')}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  className={styles.exportMenuItem}
                  onClick={handleExportPDF}
                >
                  <span className="material-symbols-outlined" style={{ color: '#EF4444', fontSize: '24px' }}>
                    picture_as_pdf
                  </span>
                  <div className={styles.menuItemContent}>
                    <div className={styles.menuItemTitle}>PDF (.pdf)</div>
                    <div className={styles.menuItemDesc}>
                      {t('patients.officialPrintableDocumentWith')}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  className={styles.exportMenuItem}
                  onClick={handleExportWord}
                >
                  <span className="material-symbols-outlined" style={{ color: '#3B82F6', fontSize: '24px' }}>
                    article
                  </span>
                  <div className={styles.menuItemContent}>
                    <div className={styles.menuItemTitle}>Word (.doc)</div>
                    <div className={styles.menuItemDesc}>
                      {t('patients.editableDocumentForMicrosoft')}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  className={styles.exportMenuItem}
                  onClick={handleExportCSV}
                >
                  <span className="material-symbols-outlined" style={{ color: '#64748B', fontSize: '24px' }}>
                    description
                  </span>
                  <div className={styles.menuItemContent}>
                    <div className={styles.menuItemTitle}>CSV (.csv)</div>
                    <div className={styles.menuItemDesc}>
                      {t('patients.standardRawTabularData')}
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>

          {canImport && (
            <button type="button" className={styles.importBtn} onClick={() => setShowImportModal(true)}>
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
                upload_file
              </span>
              <span>{t('patients.import.button')}</span>
            </button>
          )}

          {canEdit && (
            <button type="button" className={styles.newPatientBtn} onClick={() => setShowAddModal(true)}>
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                add
              </span>
              <span>{t('patients.newPatient')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter and Search Strip */}
      <div className={styles.filterStrip}>
        <div className={styles.searchBox}>
          <span className={`material-symbols-outlined ${styles.searchIcon}`}>
            search
          </span>
          <input
            type="text"
            className={styles.searchInput}
            placeholder={t('patients.searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className={styles.filterPills}>
          <button
            type="button"
            className={`${styles.filterPill} ${filter === 'all' ? styles.filterPillActive : ''}`}
            onClick={() => setFilter('all')}
          >
            {t('patients.filterAll')} ({counts.all})
          </button>
          <button
            type="button"
            className={`${styles.filterPill} ${filter === 'today' ? styles.filterPillActive : ''}`}
            onClick={() => setFilter('today')}
          >
            {t('patients.filterToday')} ({counts.today})
          </button>
          <button
            type="button"
            className={`${styles.filterPill} ${filter === 'scheduled' ? styles.filterPillActive : ''}`}
            onClick={() => setFilter('scheduled')}
          >
            {t('patients.filterScheduled')} ({counts.scheduled})
          </button>
          <button
            type="button"
            className={`${styles.filterPill} ${filter === 'debtor' ? styles.filterPillActive : ''}`}
            onClick={() => setFilter('debtor')}
          >
            {t('patients.filterDebtors')} ({counts.debtor})
          </button>
        </div>
      </div>

      {/* Desktop Virtualized Table Container (≥ 768px) */}
      <div className={styles.desktopTableView}>
        <div className={styles.tableCard}>
          <div className={styles.tableScrollContainer}>
            <div className={styles.tableInner}>
              <div className={styles.tableHeader}>
                <span>{t('patients.patientId')}</span>
                <span>{t('patients.table.phone')}</span>
                <span>{t('patients.table.lastVisit')}</span>
                <span>{t('patients.table.nextVisit')}</span>
                <span>{t('patients.table.balance')}</span>
                <span className={styles.tableHeaderRight}>{t('patients.table.actions')}</span>
              </div>

              {loading ? (
                <div style={{ padding: '20px' }}>
                  <SkeletonLoader type="table" count={8} />
                </div>
              ) : patients.length === 0 ? (
                <div className={styles.emptyState}>
                  <div className={styles.emptyIconWrapper}>
                    <span className="material-symbols-outlined" style={{ fontSize: '32px' }}>
                      person_search
                    </span>
                  </div>
                  <h4 className={styles.emptyStateTitle}>{t('patients.table.noPatientsFound')}</h4>
                  <p className={styles.emptyStateSubtitle}>
                    {search ? `"${search}" bo'yicha mos keluvchi bemor topilmadi` : "Ushbu filtr bo'yicha bemorlar mavjud emas"}
                  </p>
                  {(search || filter !== 'all') && (
                    <button
                      type="button"
                      className={styles.clearFilterBtn}
                      onClick={() => {
                        setSearch('');
                        setFilter('all');
                      }}
                    >
                      Filtrlarni tozalash
                    </button>
                  )}
                </div>
              ) : (
                <List
                  height={Math.min(Math.max(patients.length * 64, 192), 520)}
                  itemCount={patients.length}
                  itemSize={64}
                  width="100%"
                >
                  {Row}
                </List>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Streamlined Cards (< 768px) */}
      <div className={styles.mobileCardList}>
        {loading ? (
          <div style={{ padding: '10px 0' }}>
            <SkeletonLoader type="table" count={4} />
          </div>
        ) : patients.length === 0 ? (
          <div className={styles.emptyState}>
            <div className={styles.emptyIconWrapper}>
              <span className="material-symbols-outlined" style={{ fontSize: '30px' }}>
                person_search
              </span>
            </div>
            <h4 className={styles.emptyStateTitle}>{t('patients.table.noPatientsFound')}</h4>
            <p className={styles.emptyStateSubtitle}>
              {search ? `"${search}" bo'yicha bemor topilmadi` : "Bemorlar mavjud emas"}
            </p>
            {(search || filter !== 'all') && (
              <button
                type="button"
                className={styles.clearFilterBtn}
                onClick={() => {
                  setSearch('');
                  setFilter('all');
                }}
              >
                Filtrlarni tozalash
              </button>
            )}
          </div>
        ) : (
          patients.map((p) => {
            const initials = p.name
              ? p.name.split(' ').map((n) => n[0]).join('').toUpperCase()
              : 'P';
            const balNum = Number(p.balance) || 0;
            const isDebt = balNum < 0 || (p.status === 'debtor' && balNum !== 0);

            return (
              <div
                key={p.id}
                className={styles.mobilePatientCard}
                onClick={() => handleRowClick(p)}
                role="button"
                tabIndex={0}
              >
                <div className={styles.mobilePatientLeft}>
                  <div className={styles.avatarBox}>{initials}</div>
                  <div className={styles.mobilePatientInfo}>
                    <div className={styles.mobilePatientNameRow}>
                      <span className={styles.mobilePatientName}>{p.name}</span>
                      <span className={styles.patientIdBadge}>{p.id}</span>
                    </div>
                    <div className={styles.mobilePatientSub}>
                      {p.phone ? (
                        <a
                          href={`tel:${p.phone.replace(/\s+/g, '')}`}
                          className={styles.mobilePhoneLink}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: '13px' }}>call</span>
                          <span>{formatPhone(p.phone)}</span>
                        </a>
                      ) : (
                        <span style={{ color: 'var(--color-text-muted)' }}>Telefon yo'q</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className={styles.mobilePatientRight}>
                  {isDebt ? (
                    <span className={styles.debtBadge}>
                      <span className={styles.debtBadgeDot} />
                      <span>{formatUZS(-Math.abs(balNum), false)}</span>
                    </span>
                  ) : balNum > 0 ? (
                    <span className={styles.paidBadge} style={{ color: 'var(--color-cyan)', borderColor: 'rgba(6, 182, 212, 0.3)' }}>
                      +{formatUZS(balNum, false)}
                    </span>
                  ) : (
                    <span className={styles.noBalance}>—</span>
                  )}
                  <span className={`material-symbols-outlined ${styles.mobileChevron}`}>
                    chevron_right
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {!loading && patients.length > 0 && patients.length < foundCount && (
        <button type="button" className={styles.clearFilterBtn} style={{ alignSelf: 'center' }} onClick={loadMore} disabled={loadingMore}>
          {loadingMore ? t('common.loading') : t('patients.showMore', { shown: patients.length, total: foundCount })}
        </button>
      )}

      {/* Modernized New Patient Modal */}
      {showAddModal && (
        <div className={styles.modalOverlay} onClick={() => setShowAddModal(false)}>
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>{t('patients.modal.title')}</h2>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setShowAddModal(false)}
                title={t('common.close')}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handleAddPatient} className={styles.modalForm}>
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>
                  {t('patients.modal.fullName')} *
                </label>
                <input
                  required
                  type="text"
                  placeholder={t('patients.eGJohnDoe')}
                  value={newPatient.name}
                  onChange={(e) => setNewPatient({ ...newPatient, name: e.target.value })}
                  className={styles.modalInput}
                />
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>
                  {t('patients.modal.phone')} *
                </label>
                <input
                  required
                  type="text"
                  placeholder="+998 90 123 45 67"
                  value={newPatient.phone}
                  onChange={(e) => setNewPatient({ ...newPatient, phone: formatPhoneInput(e.target.value) })}
                  className={styles.modalInput}
                />
              </div>

              <div className={styles.formGroup}>
                <label className={styles.formLabel}>
                  {t('patientProfile.allergies')}
                </label>
                <input
                  type="text"
                  placeholder={t('patients.eGPenicillinLidocaine')}
                  value={newPatient.allergies}
                  onChange={(e) => setNewPatient({ ...newPatient, allergies: e.target.value })}
                  className={styles.modalInput}
                />
              </div>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className={styles.cancelBtn}
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={styles.saveBtn}
                >
                  {t('common.save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showImportModal && (
        <ImportPatientsModal
          onClose={() => setShowImportModal(false)}
          onImported={(count) => {
            fetchPatients();
            setToast({ open: true, type: 'success', title: t('patients.import.toastTitle'), message: t('patients.import.done', { count }) });
          }}
        />
      )}

      {/* Toast Feedback Notification */}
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
