import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { patientsApi } from '../../api/patientsApi';
import { odontogramApi } from '../../api/odontogramApi';
import { medicalRecordsApi } from '../../api/medicalRecordsApi';
import { treatmentPlanApi } from '../../api/treatmentPlanApi';
import { financeApi, PAYMENT_METHODS } from '../../api/financeApi';
import { teamApi } from '../../api/teamApi';
import { useAuth } from '../../hooks/useAuth';
import Odontogram from '../../components/Odontogram/Odontogram';
import StatusPill from '../../components/StatusPill/StatusPill';
import SkeletonLoader from '../../components/SkeletonLoader/SkeletonLoader';
import ReceiptModal from '../../components/ReceiptModal/ReceiptModal';
import Toast from '../../components/Toast/Toast';
import { formatUZS, formatPhone, formatFinanceDate, hasAllergies, patientAge } from '../../utils/formatters';
import XrayTab from './XrayTab';
import MedicalCardModal from './MedicalCardModal';
import styles from './PatientProfile.module.css';

const EMPTY_TREATMENT = { tooth: '', title: '', details: '' };

export default function PatientProfile() {
  const { t, i18n } = useTranslation();
  const { id } = useParams();
  const { user, canAccess, hasRole } = useAuth();
  const canViewClinical = canAccess('treatment');
  const canEditClinical = hasRole(['owner', 'doctor']);
  const canViewBilling = canAccess('finance');
  const canTakePayment = hasRole(['owner', 'accountant']);

  const [patient, setPatient] = useState(null);
  const [chartData, setChartData] = useState({});
  const [records, setRecords] = useState([]);
  const [plans, setPlans] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [clinicDoctors, setClinicDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeTab, setActiveTab] = useState(canViewClinical ? 'odontogram' : 'general');
  const [toast, setToast] = useState({ open: false, type: 'success', title: '', message: '' });
  const [saving, setSaving] = useState(false);

  // Selected tooth form
  const [selectedToothId, setSelectedToothId] = useState('16');
  const [toothStatus, setToothStatus] = useState('healthy');
  const [doctorPlan, setDoctorPlan] = useState('');
  const [doctorDiag, setDoctorDiag] = useState('');

  const [showAddTreatmentModal, setShowAddTreatmentModal] = useState(false);
  const [newTreatment, setNewTreatment] = useState(EMPTY_TREATMENT);
  const [treatmentDoctor, setTreatmentDoctor] = useState('');
  const [showDossierModal, setShowDossierModal] = useState(false);

  const [payingInvoice, setPayingInvoice] = useState(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Naqd');
  const [activeReceipt, setActiveReceipt] = useState(null);

  const showError = (title, err) => setToast({ open: true, type: 'error', title, message: err.message });
  const showSuccess = (title) => setToast({ open: true, type: 'success', title, message: '' });

  const fillToothForm = (tooth) => {
    setToothStatus(tooth?.status || 'healthy');
    setDoctorDiag(tooth?.diagnosis || '');
    setDoctorPlan(tooth?.plan || '');
  };

  // Each role loads only the parts of the card it may see
  const requestRef = useRef(0);
  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setLoadError('');
    try {
      const pat = await patientsApi.getById(id);
      if (requestId !== requestRef.current) return;
      setPatient(pat);
      if (!pat) return;
      const [chart, recs, planList, invList, team] = await Promise.all([
        canViewClinical ? odontogramApi.getChart(pat.id) : {},
        canViewClinical ? medicalRecordsApi.getByPatient(pat.id) : [],
        canViewClinical ? treatmentPlanApi.getByPatient(pat.id) : [],
        canViewBilling ? financeApi.getInvoices({ patientId: pat.id }) : [],
        canEditClinical ? teamApi.getTeam() : []
      ]);
      if (requestId !== requestRef.current) return;
      setChartData(chart);
      setRecords(recs);
      setPlans(planList);
      setInvoices(invList);
      const initialTooth = Object.values(chart).find((tooth) => tooth.status !== 'healthy') || chart['16'];
      if (initialTooth) {
        setSelectedToothId(String(initialTooth.id));
        fillToothForm(initialTooth);
      }
      const doctors = team.filter((m) => m.doctorId);
      setClinicDoctors(doctors);
      const own = doctors.find((m) => m.id === user?.id) || doctors[0];
      setTreatmentDoctor(own?.doctorId || '');
    } catch (err) {
      if (requestId === requestRef.current) setLoadError(err.message);
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [id, user?.id, canViewClinical, canViewBilling, canEditClinical]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSelectTooth = useCallback((toothId) => {
    setSelectedToothId(String(toothId));
    fillToothForm(chartData[toothId]);
  }, [chartData]);

  const handleSaveToothChanges = async () => {
    const previous = chartData[selectedToothId];
    setSaving(true);
    try {
      const updated = await odontogramApi.updateTooth(
        patient.id,
        selectedToothId,
        { ...previous, status: toothStatus, diagnosis: doctorDiag.trim(), plan: doctorPlan.trim() },
        previous?.status
      );
      setChartData((prev) => ({ ...prev, [selectedToothId]: updated }));
      showSuccess(t('patientProfile.detailsPanel.saveSuccessMsg'));
    } catch (err) {
      showError(t('patientProfile.notSaved'), err);
    } finally {
      setSaving(false);
    }
  };

  const handleAddTreatment = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await medicalRecordsApi.create({
        patientId: patient.id,
        doctorId: treatmentDoctor,
        toothNumber: newTreatment.tooth.trim() || null,
        diagnosis: newTreatment.title.trim(),
        treatmentDone: newTreatment.details.trim() || null
      });
      setShowAddTreatmentModal(false);
      setNewTreatment(EMPTY_TREATMENT);
      showSuccess(t('patientProfile.historyTab.saved'));
      setRecords(await medicalRecordsApi.getByPatient(patient.id));
    } catch (err) {
      showError(t('patientProfile.notSaved'), err);
    } finally {
      setSaving(false);
    }
  };

  const handleUploadFile = async (title, file) => {
    await medicalRecordsApi.uploadFile({ patientId: patient.id, doctorId: treatmentDoctor, title, file });
    setRecords(await medicalRecordsApi.getByPatient(patient.id));
    showSuccess(t('patientProfile.xrayTab.uploaded'));
  };

  const openPayment = (invoice) => {
    setPayingInvoice(invoice);
    setPaymentAmount(String(invoice.debt));
    setPaymentMethod(invoice.method || 'Naqd');
  };

  const handleAddPayment = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await financeApi.createPayment({
        invoiceId: payingInvoice.id,
        patientId: patient.id,
        amount: Number(paymentAmount),
        method: paymentMethod
      });
      setPayingInvoice(null);
      showSuccess(t('finance.paymentCollected'));
      setInvoices(await financeApi.getInvoices({ patientId: patient.id }));
    } catch (err) {
      showError(t('finance.paymentNotSaved'), err);
    } finally {
      setSaving(false);
    }
  };

  const currentTooth = chartData[selectedToothId] || { id: selectedToothId, name: selectedToothId };
  const toothRecords = records.filter((r) => (r.toothNumber || '').match(/\d+/)?.[0] === selectedToothId);
  const teethStats = useMemo(() => {
    const teeth = Object.values(chartData);
    const count = (...statuses) => teeth.filter((tooth) => statuses.includes(tooth.status)).length;
    return {
      treated: count('treated', 'crown'),
      pending: count('caries'),
      healthy: teeth.length ? Math.round((count('healthy') / teeth.length) * 100) : 0
    };
  }, [chartData]);

  if (loading && !patient) {
    return (
      <div className={styles.pageContainer}>
        <SkeletonLoader type="card" height="120px" />
        <SkeletonLoader type="card" height="360px" />
      </div>
    );
  }

  if (!patient) {
    return (
      <div className={styles.pageContainer}>
        <div style={{ textAlign: 'center', padding: '60px 20px', background: 'var(--color-surface)', borderRadius: '16px', border: '1px solid var(--color-border)' }}>
          <span className="material-symbols-outlined" style={{ fontSize: '48px', color: 'var(--color-text-secondary)', marginBottom: '16px' }}>
            {loadError ? 'cloud_off' : 'person_off'}
          </span>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--color-text-primary)', marginBottom: '8px' }}>
            {loadError ? t('patients.notLoaded') : t('patientProfile.patientNotFound')}
          </h2>
          <p style={{ color: 'var(--color-text-secondary)', marginBottom: '24px' }}>
            {loadError || t('patientProfile.patientNotFoundHint', { id })}
          </p>
          {loadError ? (
            <button type="button" className={styles.btnPrimary} style={{ margin: '0 auto' }} onClick={load}>{t('common.retry')}</button>
          ) : (
            <Link to="/patients" className={styles.btnPrimary} style={{ display: 'inline-flex' }}>{t('patientProfile.backToList')}</Link>
          )}
        </div>
      </div>
    );
  }

  const initials = patient.name.split(' ').filter(Boolean).map((n) => n[0]).join('').slice(0, 2).toUpperCase();
  const activeInvoices = invoices.filter((i) => i.status !== 'cancelled');
  const totalBilled = activeInvoices.reduce((sum, i) => sum + i.amount, 0);
  const totalPaid = activeInvoices.reduce((sum, i) => sum + i.paidAmount, 0);
  const remainingDebt = totalBilled - totalPaid;
  const formatDay = (value) => {
    const d = new Date(value);
    return value && !Number.isNaN(d.getTime())
      ? `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`
      : '—';
  };
  const treatments = records.filter((r) => !r.attachments?.length);
  const files = records.flatMap((r) =>
    (r.attachments || []).map((file) => ({
      ...file,
      recordId: r.id,
      title: r.diagnosis || file.name,
      date: formatDay(r.visitDate || r.createdAt),
      doctor: r.doctor?.user?.name || ''
    }))
  );

  return (
    <div className={styles.pageContainer}>
      {/* 1. Context Breadcrumb */}
      <div className={styles.breadcrumbRow}>
        <Link to="/patients" className={styles.backLink}>
          <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
            arrow_back
          </span>
          <span>{t('patientProfile.backToList')}</span>
        </Link>
        {patient?.lastVisit && (
          <div className={styles.lastVisitBadge}>
            <span>{t('patientProfile.lastVisitLabel')}</span>
            <span className={styles.dateChip}>{patient.lastVisit}</span>
          </div>
        )}
      </div>

      {/* 2. Patient Summary Dossier Card */}
      <div className={styles.summaryCard}>
        <div className={styles.patientIdentity}>
          <div className={styles.avatarWrapper}>
            <span>{initials}</span>
          </div>

          <div className={styles.identityMeta}>
            <div className={styles.nameRow}>
              <h1 className={styles.patientFullName}>{patient.name}</h1>
              <span className={styles.idBadge}>{patient.id}</span>
              {patient.telegramLinkedAt && (
                <span className={styles.telegramBadge} title={t('patientProfile.telegramLinked')}>
                  <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>send</span>
                  Telegram
                </span>
              )}
            </div>

            <div className={styles.contactRow}>
              {patient?.phone && (
                <span className={`${styles.contactItem} ${styles.contactItemMono}`}>
                  <span className="material-symbols-outlined" style={{ fontSize: '16px', color: 'var(--color-cyan-hover)' }}>
                    call
                  </span>
                  {formatPhone(patient.phone)}
                </span>
              )}
              {patient?.birthdate && (
                <>
                  <span className={styles.separatorDot} />
                  <span className={styles.contactItem}>
                    <span className="material-symbols-outlined" style={{ fontSize: '16px', color: 'var(--color-text-secondary)' }}>
                      cake
                    </span>
                    {formatDay(patient.birthdate)} {patientAge(patient) !== null ? `(${patientAge(patient)} ${t('patientProfile.yearsOld')})` : ''}
                  </span>
                </>
              )}
              {hasAllergies(patient) && (
                <>
                  <span className={styles.separatorDot} />
                  <span className={styles.allergyBadge}>
                    <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                      warning
                    </span>
                    {t('patientProfile.allergyPrefix')} {patient.allergies}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className={styles.summaryActions}>
          {canViewClinical && (
          <button
            type="button"
            className={styles.btnSecondary}
            onClick={() => setShowDossierModal(true)}
            title={t('patientProfile.clinicalRecord')}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              assignment
            </span>
            <span>{t('patientProfile.clinicalRecord')}</span>
          </button>
          )}
          {canAccess('calendar') && <Link to="/calendar" className={styles.btnPrimary}>
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              calendar_add_on
            </span>
            <span>{t('patientProfile.newAppointment')}</span>
          </Link>}
        </div>
      </div>

      {loadError && <p role="alert" style={{ color: 'var(--color-danger)', fontSize: '13px' }}>{loadError}</p>}

      {/* 3. Medical Tabs Navigation */}
      <div className={styles.tabsNav}>
        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === 'general' ? styles.tabBtnActive : ''}`}
          onClick={() => setActiveTab('general')}
        >
          <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
            clinical_notes
          </span>
          <span>{t('patientProfile.tabs.overview')}</span>
        </button>

        {canViewClinical && (
        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === 'odontogram' ? styles.tabBtnActive : ''}`}
          onClick={() => setActiveTab('odontogram')}
        >
          <span style={{ width: 8, height: 8, borderRadius: 9999, background: 'var(--color-cyan)' }} />
          <span>{t('patientProfile.tabs.odontogram')}</span>
        </button>
        )}

        {canViewClinical && (
        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === 'history' ? styles.tabBtnActive : ''}`}
          onClick={() => setActiveTab('history')}
        >
          <span>{t('patientProfile.tabs.history')}</span>
          <span className={styles.tabCountBadge}>{treatments.length}</span>
        </button>
        )}

        {canViewClinical && (
        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === 'xray' ? styles.tabBtnActive : ''}`}
          onClick={() => setActiveTab('xray')}
        >
          <span>{t('patientProfile.tabs.xray')}</span>
          <span className={styles.tabCountBadge}>{files.length}</span>
        </button>
        )}

        {canViewBilling && (
        <button
          type="button"
          className={`${styles.tabBtn} ${activeTab === 'billing' ? styles.tabBtnActive : ''}`}
          onClick={() => setActiveTab('billing')}
        >
          <span>{t('patientProfile.tabs.billing')}</span>
          {remainingDebt > 0 && (
            <span style={{ fontSize: '10px', background: 'var(--color-danger)', color: '#fff', padding: '1px 6px', borderRadius: 9999 }}>
              {t('patientProfile.debtBadge')}
            </span>
          )}
        </button>
        )}
      </div>

      {/* ========================================================
          TAB 1: ODONTOGRAM
          ======================================================== */}
      {activeTab === 'odontogram' && (
        <div className={styles.workspaceGrid}>
          {/* Left Column (8 cols): SVG Odontogram & Stats */}
          <div className={styles.leftColumn}>
            <Odontogram
              chartData={chartData}
              selectedToothId={selectedToothId}
              onSelectTooth={handleSelectTooth}
            />

            {/* Quick Treatment Statistics Cards */}
            <div className={styles.statsRow}>
              <div className={styles.quickStatCard}>
                <div>
                  <span className={styles.statTitle}>{t('patientProfile.quickStats.treatedTeeth')}</span>
                  <div className={styles.statVal}>{teethStats.treated} {t('common.qty')}</div>
                </div>
                <div className={styles.statIconBox}>
                  <span className="material-symbols-outlined" style={{ color: 'var(--color-mint)', fontSize: '20px' }}>
                    verified
                  </span>
                </div>
              </div>

              <div className={styles.quickStatCard}>
                <div>
                  <span className={styles.statTitle}>{t('patientProfile.quickStats.treatmentPending')}</span>
                  <div className={`${styles.statVal} ${styles.statValDanger}`}>{teethStats.pending} {t('common.qty')}</div>
                </div>
                <div className={styles.statIconBox} style={{ backgroundColor: 'var(--color-danger-bg)' }}>
                  <span className="material-symbols-outlined" style={{ color: 'var(--color-danger)', fontSize: '20px' }}>
                    healing
                  </span>
                </div>
              </div>

              <div className={styles.quickStatCard}>
                <div>
                  <span className={styles.statTitle}>{t('patientProfile.quickStats.healthyShare')}</span>
                  <div className={styles.statVal}>{teethStats.healthy}%</div>
                </div>
                <div className={styles.statIconBox}>
                  <span className="material-symbols-outlined" style={{ color: 'var(--color-cyan-hover)', fontSize: '20px' }}>
                    dentistry
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column (4 cols): Tooth Details Panel */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className={styles.detailsPanel}>
              <div className={styles.detailsHeader}>
                <div>
                  <div className={styles.toothBadgeRow}>
                    <span className={styles.detailsTitle}>{t('patientProfile.detailsPanel.title')}</span>
                    <span className={styles.toothBadge}>{t('patientProfile.detailsPanel.toothPrefix')}{selectedToothId}</span>
                  </div>
                  <div className={styles.toothFullName}>{currentTooth.name}</div>
                </div>

                <button
                  type="button"
                  style={{ padding: '6px', borderRadius: '6px', color: 'var(--color-text-secondary)', background: 'var(--color-surface-container-low)' }}
                  title={t('common.details')}
                  onClick={() => handleSelectTooth(selectedToothId)}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                    sync
                  </span>
                </button>
              </div>

              {/* Status Select & One-Click Quick Pills */}
              <div className={styles.panelField}>
                <label className={styles.fieldLabel}>{t('patientProfile.detailsPanel.currentStatus')}</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '6px', marginBottom: '8px' }}>
                  {[
                    { id: 'healthy', label: t('odontogram.conditions.healthy'), color: 'var(--color-text-secondary, #64748B)', bg: 'rgba(100, 116, 139, 0.08)' },
                    { id: 'caries', label: t('odontogram.conditions.caries'), color: '#EF4444', bg: 'rgba(239, 68, 68, 0.1)' },
                    { id: 'treated', label: t('odontogram.conditions.treated'), color: '#10B981', bg: 'rgba(16, 185, 129, 0.1)' },
                    { id: 'crown', label: t('odontogram.conditions.crown'), color: '#2563EB', bg: 'rgba(37, 99, 235, 0.1)' },
                    { id: 'missing', label: `✕ ${t('odontogram.conditions.missing')}`, color: '#64748B', bg: 'rgba(100, 116, 139, 0.1)' },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      disabled={!canEditClinical}
                      onClick={() => setToothStatus(st.id)}
                      style={{
                        padding: '6px 8px',
                        borderRadius: '6px',
                        border: toothStatus === st.id ? `2px solid ${st.color}` : '1px solid var(--color-border)',
                        background: toothStatus === st.id ? st.bg : 'var(--color-surface-container-low)',
                        color: toothStatus === st.id ? st.color : 'var(--color-text-secondary)',
                        fontWeight: toothStatus === st.id ? 700 : 500,
                        fontSize: '11px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: st.color }} />
                      <span>{st.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Clinical Diagnosis Box */}
              <div className={styles.panelField}>
                <label className={styles.fieldLabel}>{t('patientProfile.detailsPanel.clinicalDiagnosis')}</label>
                <textarea
                  className={styles.textareaInput}
                  rows={2}
                  value={doctorDiag}
                  onChange={(e) => setDoctorDiag(e.target.value)}
                  aria-label={t('patientProfile.detailsPanel.clinicalDiagnosis')}
                  readOnly={!canEditClinical}
                />
              </div>

              {/* Treatment Plan Textarea */}
              <div className={styles.panelField}>
                <label className={styles.fieldLabel}>{t('patientProfile.detailsPanel.treatmentPlanNote')}</label>
                <textarea
                  className={styles.textareaInput}
                  rows={3}
                  value={doctorPlan}
                  onChange={(e) => setDoctorPlan(e.target.value)}
                  readOnly={!canEditClinical}
                  placeholder={t('patientProfile.detailsPanel.planPlaceholder')}
                />
              </div>

              {/* Tooth Specific History */}
              <div className={styles.historySection}>
                <span className={styles.fieldLabel}>{t('patientProfile.detailsPanel.toothHistory')}</span>
                {toothRecords.length > 0 ? (
                  toothRecords.map((r) => (
                    <div key={r.id} className={styles.historyItem}>
                      <div className={styles.historyHeader}>
                        <span className={styles.historyDate}>{formatDay(r.visitDate || r.createdAt)}</span>
                        <span className={styles.historyDoctor}>{r.doctor?.user?.name}</span>
                      </div>
                      <p className={styles.historyNote}>{[r.diagnosis, r.treatmentDone].filter(Boolean).join(' — ')}</p>
                    </div>
                  ))
                ) : (
                  <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', padding: '8px 0' }}>
                    {t('patientProfile.detailsPanel.noToothHistory')}
                  </div>
                )}
              </div>

              {canEditClinical && <div className={styles.panelActions}>
                <button
                  type="button"
                  className={styles.saveBtn}
                  onClick={handleSaveToothChanges}
                  disabled={saving}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                    check
                  </span>
                  <span>{t('patientProfile.detailsPanel.saveChanges')}</span>
                </button>

                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={() => handleSelectTooth(selectedToothId)}
                >
                  {t('common.cancel')}
                </button>
              </div>}
            </div>
          </div>
        </div>
      )}

      {/* General data recorded for the patient */}
      {activeTab === 'general' && (
        <div className={styles.tabContentContainer}>
          <div className={styles.medicalCard}>
            <div className={styles.cardHeaderTitle}>
              <div className={styles.cardHeaderIcon}>
                <span className="material-symbols-outlined">badge</span>
              </div>
              <h3 className={styles.cardTitle}>{t('patientProfile.generalAnamnesis.personalInfoTitle')}</h3>
            </div>
            <div className={styles.infoGrid}>
              {[
                [t('patientProfile.generalAnamnesis.fullName'), patient.name],
                [t('patientProfile.generalAnamnesis.patientId'), patient.id],
                [t('patientProfile.phone'), patient.phone && formatPhone(patient.phone)],
                [
                  t('patientProfile.generalAnamnesis.birthAndAge'),
                  [patient.birthdate && formatDay(patient.birthdate), patientAge(patient) !== null && `${patientAge(patient)} ${t('patientProfile.yearsOld')}`]
                    .filter(Boolean)
                    .join(' • ')
                ],
                [t('patientProfile.generalAnamnesis.drugAllergy'), patient.allergies],
                [t('patientProfile.generalAnamnesis.notes'), patient.notes],
                [t('patientProfile.generalAnamnesis.registered'), formatDay(patient.createdAt)],
                [t('patientProfile.generalAnamnesis.nextVisit'), patient.nextVisit]
              ].map(([label, value]) => (
                <div key={label} className={styles.infoBlock}>
                  <span className={styles.infoLabel}>{label}</span>
                  <span className={styles.infoValue}>{value || '—'}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 3: TREATMENT HISTORY TIMELINE
          ======================================================== */}
      {activeTab === 'history' && (
        <div className={styles.tabContentContainer}>
          <div className={styles.historyTimeline}>
            <div className={styles.historyTimelineHeader}>
              <div>
                <h3 className={styles.cardTitle}>{t('patientProfile.historyTab.title')}</h3>
                <p className={styles.cardSub}>{t('patientProfile.historyTab.sub')}</p>
              </div>

              {canEditClinical && (
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={() => setShowAddTreatmentModal(true)}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                  add
                </span>
                <span>{t('patientProfile.historyTab.addNewTreatment')}</span>
              </button>
              )}
            </div>

            {treatments.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '48px 16px', color: 'var(--color-text-secondary)', background: 'var(--color-surface-container-low)', borderRadius: '12px' }}>
                <span className="material-symbols-outlined" style={{ fontSize: '42px', opacity: 0.45, marginBottom: '8px', color: 'var(--color-cyan)' }}>
                  medical_services
                </span>
                <p style={{ fontSize: '14px', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                  {t('patientProfile.historyTab.empty')}
                </p>
              </div>
            ) : (
              treatments.map((tr) => (
              <div key={tr.id} className={styles.timelineCard}>
                <div className={styles.timelineTop}>
                  <div className={styles.timelineDateRow}>
                    <span className={styles.timelineDateBadge}>{formatDay(tr.visitDate || tr.createdAt)}</span>
                    {tr.toothNumber && <span className={styles.timelineToothBadge}>{t('patientProfile.detailsPanel.toothPrefix')}{tr.toothNumber}</span>}
                    <h4 className={styles.timelineProcTitle}>{tr.diagnosis || tr.complaints || tr.treatmentDone}</h4>
                  </div>
                </div>

                {tr.treatmentDone && tr.diagnosis && <p className={styles.timelineDesc}>{tr.treatmentDone}</p>}

                <div className={styles.timelineBottom}>
                  <div className={styles.timelineDoctor}>
                    <span className="material-symbols-outlined" style={{ fontSize: '16px', color: 'var(--color-cyan-hover)' }}>
                      stethoscope
                    </span>
                    <span>{tr.doctor?.user?.name || '—'}</span>
                  </div>

                </div>
              </div>
            )))}
          </div>
        </div>
      )}

      {activeTab === 'xray' && (
        <XrayTab files={files} canUpload={canEditClinical && Boolean(treatmentDoctor)} onUpload={handleUploadFile} />
      )}

      {/* ========================================================
          TAB 5: BILLING & INVOICES
          ======================================================== */}
      {activeTab === 'billing' && (
        <div className={styles.tabContentContainer}>
          {/* Summary stats */}
          <div className={styles.billingSummaryGrid}>
            <div className={styles.billingStatBox}>
              <div className={styles.billingStatLabel}>{t('patientProfile.billingTab.totalBilled')}</div>
              <div className={styles.billingStatVal}>{formatUZS(totalBilled)}</div>
            </div>

            <div className={styles.billingStatBox}>
              <div className={styles.billingStatLabel} style={{ color: 'var(--color-mint-text)' }}>
                {t('patientProfile.billingTab.totalPaid')}
              </div>
              <div className={styles.billingStatVal} style={{ color: 'var(--color-mint-text)' }}>
                {formatUZS(totalPaid)}
              </div>
            </div>

            <div className={styles.billingStatBox}>
              <div className={styles.billingStatLabel} style={{ color: remainingDebt > 0 ? 'var(--color-danger)' : 'var(--color-text-secondary)' }}>
                {t('patientProfile.billingTab.remainingDebt')}
              </div>
              <div className={styles.billingStatVal} style={{ color: remainingDebt > 0 ? 'var(--color-danger)' : 'var(--color-text-primary)' }}>
                {formatUZS(remainingDebt)}
              </div>
            </div>
          </div>

          {/* Invoices table */}
          <div className={styles.billingTableCard}>
            <div className={styles.tableHeader}>
              <div>
                <h3 className={styles.cardTitle}>{t('patientProfile.billingTab.invoiceReceiptsTitle')}</h3>
                <p className={styles.cardSub}>{t('patientProfile.billingTab.invoiceReceiptsSub')}</p>
              </div>

            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: 'var(--color-surface-container-low)', borderBottom: '1px solid var(--color-border)' }}>
                    <th style={{ padding: '12px 16px', fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--color-text-secondary)' }}>{t('patientProfile.billingTab.colReceiptNo')}</th>
                    <th style={{ padding: '12px 16px', color: 'var(--color-text-secondary)' }}>{t('patientProfile.billingTab.colDate')}</th>
                    <th style={{ padding: '12px 16px', color: 'var(--color-text-secondary)' }}>{t('patientProfile.billingTab.colService')}</th>
                    <th style={{ padding: '12px 16px', color: 'var(--color-text-secondary)' }}>{t('patientProfile.billingTab.colMethod')}</th>
                    <th style={{ padding: '12px 16px', textAlign: 'right', color: 'var(--color-text-secondary)' }}>{t('patientProfile.billingTab.colAmount')}</th>
                    <th style={{ padding: '12px 16px', textAlign: 'center', color: 'var(--color-text-secondary)' }}>{t('patientProfile.billingTab.colStatus')}</th>
                    <th style={{ padding: '12px 16px', textAlign: 'center', color: 'var(--color-text-secondary)' }}>{t('patientProfile.billingTab.colAction')}</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.length === 0 ? (
                    <tr>
                      <td colSpan="7" style={{ textAlign: 'center', padding: '36px 16px', color: 'var(--color-text-secondary)' }}>
                        <span className="material-symbols-outlined" style={{ fontSize: '36px', opacity: 0.45, marginBottom: '8px', color: 'var(--color-cyan)' }}>
                          receipt_long
                        </span>
                        <p style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                          {t('patientProfile.billingTab.empty')}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    invoices.map((inv) => (
                    <tr key={inv.id} style={{ borderBottom: '1px solid var(--color-border-subtle)' }}>
                      <td style={{ padding: '12px 16px', fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--color-cyan-hover)' }}>
                        {inv.id}
                      </td>
                      <td style={{ padding: '12px 16px', fontFamily: 'var(--font-mono)', color: 'var(--color-text-secondary)' }}>
                        {formatFinanceDate(inv.date, i18n.language)}
                      </td>
                      <td style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                        {inv.procedure}
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{ padding: '2px 8px', borderRadius: '4px', background: 'var(--color-surface-container-low)', fontSize: '11px', fontWeight: 600 }}>
                          {inv.method || '—'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                        {formatUZS(inv.amount)}
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        <StatusPill status={inv.status === 'paid' ? 'completed' : 'pending'} label={inv.status === 'paid' ? t('patientProfile.billingTab.statusPaid') : t('patientProfile.billingTab.statusPending')} />
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        <button
                          type="button"
                          style={{ padding: '6px 10px', borderRadius: '6px', background: 'var(--color-surface-container-low)', color: 'var(--color-text-primary)', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                          onClick={() => setActiveReceipt(inv)}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                            print
                          </span>
                          <span>{t('patientProfile.billingTab.printBtn')}</span>
                        </button>
                        {canTakePayment && inv.debt > 0 && (
                          <button type="button" className={styles.payInvoiceBtn} onClick={() => openPayment(inv)}>
                            {t('finance.pay')}
                          </button>
                        )}
                      </td>
                    </tr>
                  )))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL: ADD NEW TREATMENT
          ======================================================== */}
      {/* ========================================================
          MODAL: ADD NEW TREATMENT
          ======================================================== */}
      {showAddTreatmentModal && (
        <div className={styles.lightboxOverlay} onClick={() => setShowAddTreatmentModal(false)}>
          <div className={styles.receiptModalCard} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                {t('patientProfile.addTreatmentModal.title')}
              </h3>
              <button type="button" onClick={() => setShowAddTreatmentModal(false)} style={{ color: 'var(--color-text-secondary)' }}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleAddTreatment} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label className={styles.fieldLabel}>{t('patientProfile.addTreatmentModal.toothNumber')}</label>
                <input
                  type="text"
                  className={styles.selectInput}
                  value={newTreatment.tooth}
                  onChange={(e) => setNewTreatment({ ...newTreatment, tooth: e.target.value })}
                  placeholder={t('patientProfile.addTreatmentModal.toothPlaceholder')}
                />
              </div>

              <div>
                <label className={styles.fieldLabel}>{t('patientProfile.addTreatmentModal.procName')}</label>
                <input
                  type="text"
                  className={styles.selectInput}
                  value={newTreatment.title}
                  onChange={(e) => setNewTreatment({ ...newTreatment, title: e.target.value })}
                  placeholder={t('patients.eGRootCanal')}
                  required
                />
              </div>

              <div>
                <label className={styles.fieldLabel}>{t('patientProfile.addTreatmentModal.details')}</label>
                <textarea
                  className={styles.textareaInput}
                  rows={3}
                  value={newTreatment.details}
                  onChange={(e) => setNewTreatment({ ...newTreatment, details: e.target.value })}
                />
              </div>

              <div>
                <label className={styles.fieldLabel}>{t('patientProfile.addTreatmentModal.attendingDoctor')}</label>
                <select
                  className={styles.selectInput}
                  value={treatmentDoctor}
                  onChange={(e) => setTreatmentDoctor(e.target.value)}
                  required
                >
                  {clinicDoctors.map((doc) => (
                    <option key={doc.doctorId} value={doc.doctorId}>
                      {doc.name}{doc.title ? ` (${doc.title})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button type="submit" disabled={saving} className={styles.btnPrimary} style={{ flex: 1, justifyContent: 'center' }}>
                  {t('patientProfile.addTreatmentModal.saveAndAdd')}
                </button>
                <button type="button" className={styles.btnSecondary} onClick={() => setShowAddTreatmentModal(false)}>
                  {t('common.cancel')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL: ACCEPT PAYMENT
          ======================================================== */}
      {payingInvoice && (
        <div className={styles.lightboxOverlay} onClick={() => setPayingInvoice(null)}>
          <div className={styles.receiptModalCard} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                {t('patientProfile.paymentModal.title')}
              </h3>
              <button type="button" onClick={() => setPayingInvoice(null)} style={{ color: 'var(--color-text-secondary)' }}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleAddPayment} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ padding: '12px', background: 'var(--color-surface-container-low)', borderRadius: '8px' }}>
                <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>{t('patientProfile.paymentModal.outstandingDebt')}</div>
                <div style={{ fontSize: '20px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--color-danger)' }}>
                  {formatUZS(payingInvoice.debt)}
                </div>
              </div>

              <div>
                <label className={styles.fieldLabel}>{t('patientProfile.paymentModal.payingAmount')}</label>
                <input
                  type="number"
                  className={styles.selectInput}
                  value={paymentAmount}
                  min="1"
                  max={payingInvoice.debt}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className={styles.fieldLabel}>{t('patientProfile.paymentModal.paymentMethod')}</label>
                <select
                  className={styles.selectInput}
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>{method}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button type="submit" disabled={saving} className={styles.btnPrimary} style={{ flex: 1, justifyContent: 'center' }}>
                  {t('patientProfile.paymentModal.confirmPayment')}
                </button>
                <button type="button" className={styles.btnSecondary} onClick={() => setPayingInvoice(null)}>
                  {t('common.cancel')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activeReceipt && <ReceiptModal invoice={activeReceipt} onClose={() => setActiveReceipt(null)} />}

      {showDossierModal && (
        <MedicalCardModal
          patient={patient}
          chart={chartData}
          records={records}
          plan={plans[0]}
          formatDay={formatDay}
          onClose={() => setShowDossierModal(false)}
        />
      )}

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
