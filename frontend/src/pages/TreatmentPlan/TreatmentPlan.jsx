import React, { useState, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Odontogram from '../../components/Odontogram/Odontogram';
import { odontogramApi } from '../../api/odontogramApi';
import { treatmentPlanApi } from '../../api/treatmentPlanApi';
import { patientsApi } from '../../api/patientsApi';
import { teamApi } from '../../api/teamApi';
import { servicesApi } from '../../api/servicesApi';
import { useAuth } from '../../hooks/useAuth';
import StatusPill from '../../components/StatusPill/StatusPill';
import Toast from '../../components/Toast/Toast';
import Logo from '../../components/Logo/Logo';
import { formatUZS, formatPhone } from '../../utils/formatters';
import styles from './TreatmentPlan.module.css';

const STATUS_OPTIONS = [
  { key: 'completed', labelUz: 'Yakunlandi', labelEn: 'Completed', dotColor: 'var(--color-mint)' },
  { key: 'in_progress', labelUz: 'Jarayonda', labelEn: 'In Progress', dotColor: 'var(--color-cyan)' },
  { key: 'scheduled', labelUz: 'Rejalashtirilgan', labelEn: 'Scheduled', dotColor: 'var(--color-info)' },
  { key: 'cancelled', labelUz: 'Bekor qilingan', labelEn: 'Cancelled', dotColor: '#EF4444' }
];

const normalizeTooth = (t) => (t ? String(t).replace('#', '').trim() : '');

const formatDay = (value) => {
  const d = value ? new Date(value) : new Date();
  return Number.isNaN(d.getTime())
    ? String(value)
    : `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
};

const EMPTY_STEP = { title: '', desc: '', tooth: '', price: '', status: 'scheduled' };

const sumPrices = (items) => items.reduce((sum, item) => sum + (Number(item.price) || 0), 0);

function planStatus(items) {
  const active = items.filter((i) => i.status !== 'cancelled');
  if (active.length > 0 && active.every((i) => i.status === 'completed')) return 'completed';
  if (active.some((i) => i.status !== 'scheduled')) return 'in_progress';
  return 'proposed';
}

export default function TreatmentPlan() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlPatientId = searchParams.get('patientId');
  const { user, hasRole } = useAuth();
  const canEdit = hasRole(['owner', 'doctor']);

  const [patientsList, setPatientsList] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [plan, setPlan] = useState(null);
  const [items, setItems] = useState([]);
  const [services, setServices] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [openDropdownStep, setOpenDropdownStep] = useState(null);
  const [toast, setToast] = useState({ open: false, type: 'success', title: '', message: '' });
  const showError = (err) => setToast({ open: true, type: 'error', title: t('patientProfile.notSaved'), message: err.message });
  const dropdownRef = useRef(null);

  // Odontogram Integration States
  const [chartData, setChartData] = useState({});
  const [selectedToothId, setSelectedToothId] = useState(null);
  const [showToothSheet, setShowToothSheet] = useState(false);
  const [filterByTooth, setFilterByTooth] = useState(false);

  // 1. Patients for the selector, plus services and doctors used when a step is added
  useEffect(() => {
    let active = true;
    patientsApi.getEvery()
      .then((list) => {
        if (!active) return;
        setPatientsList(list);
        if (list.length === 0) setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err.message);
        setLoading(false);
      });
    Promise.allSettled([servicesApi.getAll(), teamApi.getTeam()]).then(([serviceList, team]) => {
      if (!active) return;
      if (serviceList.status === 'fulfilled') setServices(serviceList.value.filter((s) => s.isActive !== false));
      if (team.status === 'fulfilled') setDoctors(team.value.filter((m) => m.doctorId));
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (patientsList.length === 0) return;
    const wanted = (urlPatientId || '').replace(/^P-/i, '');
    setSelectedPatient(patientsList.find((p) => p.id.replace(/^P-/i, '') === wanted) || patientsList[0]);
  }, [patientsList, urlPatientId]);

  // 2. Newest plan and tooth chart of the selected patient
  useEffect(() => {
    if (!selectedPatient?.id) return undefined;
    let isCurrent = true;
    setLoading(true);
    setLoadError('');
    setPlan(null);
    setItems([]);
    setChartData({});
    setSelectedToothId(null);
    setFilterByTooth(false);
    Promise.all([
      odontogramApi.getChart(selectedPatient.id),
      treatmentPlanApi.getByPatient(selectedPatient.id)
    ])
      .then(([chart, plans]) => {
        if (!isCurrent) return;
        setChartData(chart);
        setPlan(plans[0] || null);
        setItems(plans[0]?.items || []);
      })
      .catch((err) => { if (isCurrent) setLoadError(err.message); })
      .finally(() => { if (isCurrent) setLoading(false); });
    return () => { isCurrent = false; };
  }, [selectedPatient?.id]);

  const handleSelectTooth = (toothId) => {
    setSelectedToothId(toothId);
    setShowToothSheet(true);
  };

  const [newStep, setNewStep] = useState(EMPTY_STEP);

  const activeItems = items.filter((p) => p.status !== 'cancelled');
  const completedCount = items.filter((p) => p.status === 'completed').length;
  const inProgressCount = items.filter((p) => p.status === 'in_progress').length;
  const scheduledCount = items.filter((p) => p.status === 'scheduled').length;
  const totalAmount = sumPrices(activeItems);
  const doneAmount = sumPrices(activeItems.filter((p) => p.status === 'completed'));
  const remainingAmount = totalAmount - doneAmount;
  const progressPercent = activeItems.length > 0 ? Math.round((completedCount / activeItems.length) * 100) : 0;
  const ownDoctor = doctors.find((m) => m.id === user?.id);
  const planDoctor = (plan?.doctorId && doctors.find((m) => m.doctorId === plan.doctorId)) || ownDoctor || doctors[0];
  const clinicName = user?.clinic || 'DentUz';
  const clinicPhone = user?.clinicInfo?.phone ? formatPhone(user.clinicInfo.phone) : '';
  const planDate = formatDay(plan?.createdAt);

  /** Saves the steps to the patient's plan; the page changes only after the server accepts them. */
  const savePlan = async (nextItems) => {
    const total = sumPrices(nextItems.filter((i) => i.status !== 'cancelled'));
    const payload = {
      patientId: selectedPatient.id,
      title: plan?.title || t('treatmentPlan.title'),
      items: nextItems,
      status: planStatus(nextItems),
      totalAmount: total,
      finalAmount: Math.max(0, total - (Number(plan?.discountAmount) || 0))
    };
    const saved = plan
      ? await treatmentPlanApi.update(plan.id, payload)
      : await treatmentPlanApi.create({ ...payload, doctorId: planDoctor?.doctorId || null });
    setPlan(saved);
    setItems(saved.items || nextItems);
  };

  const [exportingExcel, setExportingExcel] = useState(false);

  const handleExportExcel = async () => {
    try {
      setExportingExcel(true);
      const { exportTreatmentPlanToExcel } = await import('../../utils/exportTreatmentPlanExcel');
      await exportTreatmentPlanToExcel({
        planId: plan?.id || '—',
        patient: {
          name: selectedPatient.name,
          id: selectedPatient.id,
          phone: selectedPatient.phone ? formatPhone(selectedPatient.phone) : '—',
          doctor: planDoctor?.name || '—'
        },
        clinic: { name: clinicName },
        items,
        totalAmount,
        doneAmount,
        remainingAmount,
        language: i18n.language
      });
    } catch (err) {
      setToast({ open: true, type: 'error', title: t('finance.exportFailed'), message: err.message });
    } finally {
      setExportingExcel(false);
    }
  };

  const handleAddStep = async (e) => {
    e.preventDefault();
    const lastStep = Math.max(0, ...items.map((i) => parseInt(i.step, 10) || 0));
    setSaving(true);
    try {
      await savePlan([...items, {
        step: String(lastStep + 1).padStart(2, '0'),
        title: newStep.title.trim(),
        desc: newStep.desc.trim(),
        tooth: normalizeTooth(newStep.tooth),
        date: new Date().toISOString(),
        price: Number(newStep.price) || 0,
        status: newStep.status
      }]);
      setShowAddModal(false);
      setNewStep(EMPTY_STEP);
      setToast({ open: true, type: 'success', title: t('treatmentPlan.saved'), message: '' });
    } catch (err) {
      showError(err);
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpenDropdownStep(null);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpenDropdownStep(null);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openDropdownStep]);

  const handleSelectStatus = async (stepId, newStatus) => {
    setOpenDropdownStep(null);
    setSaving(true);
    try {
      await savePlan(items.map((item) => (item.step === stepId ? { ...item, status: newStatus } : item)));
      setToast({ open: true, type: 'success', title: t('treatmentPlan.saved'), message: '' });
    } catch (err) {
      showError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.pageContainer}>
      {/* 1. Breadcrumb / Context Bar & Patient Selector */}
      <div className={styles.breadcrumbRow} style={{ flexWrap: 'wrap', gap: '12px', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Link to={selectedPatient ? `/patients/${(selectedPatient.id || '').replace(/^P-/i, '')}` : '/patients'} className={styles.backLink}>
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              arrow_back
            </span>
            <span>
              {t('patientProfile.backToList')}: <strong style={{ color: 'var(--color-text-primary)' }}>{selectedPatient?.name || 'Bemor'} ({selectedPatient?.id || '—'})</strong>
            </span>
          </Link>
        </div>

        {patientsList.length > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)', fontWeight: 600 }}>{t('treatmentPlan.patient')}:</span>
            <select
              value={selectedPatient?.id || ''}
              onChange={(e) => {
                const found = patientsList.find(p => p.id === e.target.value);
                if (found) {
                  setSelectedPatient(found);
                  setSearchParams({ patientId: found.id });
                }
              }}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid var(--color-border)',
                background: 'var(--color-surface-container-low)',
                color: 'var(--color-text-primary)',
                fontSize: '12px',
                fontWeight: 600,
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              {patientsList.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.id})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* 2. Header Area */}
      <div className={styles.headerCard}>
        <div className={styles.headerInfo}>
          <div className={styles.tagRow}>
            <span className={styles.planTag}>{plan ? plan.id : t('treatmentPlan.noPlan')}</span>
          </div>

          <div className={styles.titleRow}>
            <h1 className={styles.planTitle}>{t('treatmentPlan.title')}</h1>
            <span className={styles.h1ProgressBadge}>
              <span className={styles.h1BadgeDot} />
              {progressPercent}% {t('treatmentPlan.planProgress')}
            </span>
          </div>

          <div className={styles.metaRow}>
            <span>{t('treatmentPlan.patient')}: <strong style={{ color: 'var(--color-text-primary)' }}>{selectedPatient?.name || '—'}</strong></span>
            <span className={styles.metaSeparator}>/</span>
            <span>ID: <strong style={{ fontFamily: 'var(--font-mono)' }}>{selectedPatient?.id || '—'}</strong></span>
            <span className={styles.metaSeparator}>/</span>
            <span>{t('dashboard.doctor')}: <strong>{planDoctor?.name || '—'}</strong></span>
          </div>

          {/* Integrated progress bar directly inside headerCard */}
          <div className={styles.headerProgressRow}>
            <div className={styles.headerProgressCounts}>
              <span>{t('treatmentPlan.total')}: <strong style={{ color: 'var(--color-text-primary)' }}>{items.length} {t('common.qty')}</strong></span>
              <span>•</span>
              <span>{t('treatmentPlan.done')}: <strong style={{ color: 'var(--color-mint-text)' }}>{completedCount} {t('common.qty')}</strong></span>
              <span>•</span>
              <span>{t('treatmentPlan.pending')}: <strong style={{ color: 'var(--color-cyan-hover)' }}>{inProgressCount + scheduledCount} {t('common.qty')}</strong></span>
            </div>
            <div className={styles.headerProgressBarBg}>
              <div className={styles.headerProgressBarFill} style={{ width: `${progressPercent}%` }} />
            </div>
          </div>
        </div>

        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.printBtn}
            disabled={items.length === 0}
            onClick={() => setShowPdfModal(true)}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              picture_as_pdf
            </span>
            <span>{t('treatmentPlan.printOfficialPdf')}</span>
          </button>

          {canEdit && <button
            type="button"
            className={styles.addProcBtn}
            disabled={!selectedPatient || loading || Boolean(loadError)}
            onClick={() => setShowAddModal(true)}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              add
            </span>
            <span>{t('treatmentPlan.addStep')}</span>
          </button>}
        </div>
      </div>

      {loadError && <p role="alert" style={{ color: 'var(--color-danger)', fontSize: '13px' }}>{loadError}</p>}

      {/* 3. FDI Odontogram Interactive Arch Visualizer */}
      <section className={styles.odontogramSection}>
        <div className={styles.odontogramSectionHeader}>
          <div className={styles.odontogramTitleGroup}>
            <div className={styles.odontogramIconSquircle}>
              <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>
                dentistry
              </span>
            </div>
            <div>
              <div className={styles.odontogramSectionTitle}>
                {t('odontogram.title')}
              </div>
              <div className={styles.odontogramSectionSub}>
                {t('treatmentPlan.clickAnyToothTo')}
              </div>
            </div>
          </div>

          <div className={styles.odontogramFilterPills}>
            {selectedToothId && (
              <div
                className={styles.toothFilterChip}
                onClick={() => setFilterByTooth(!filterByTooth)}
                style={{ cursor: 'pointer' }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>
                  {filterByTooth ? 'filter_alt' : 'filter_alt_off'}
                </span>
                <span>
                  {filterByTooth
                    ? t('treatmentPlan.filteredTooth', { id: selectedToothId })
                    : t('treatmentPlan.selectedTooth', { id: selectedToothId })}
                </span>
                <button
                  type="button"
                  className={styles.clearFilterBtn}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedToothId(null);
                    setFilterByTooth(false);
                  }}
                  title="Tozalash"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>close</span>
                </button>
              </div>
            )}
            {selectedToothId && (
              <button
                type="button"
                className={styles.toothFilterChip}
                onClick={() => setShowToothSheet(true)}
                style={{ background: 'var(--color-surface-container)' }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>
                  assignment
                </span>
                <span>{t('treatmentPlan.toothSheet')}</span>
              </button>
            )}
          </div>
        </div>

        <Odontogram
          hideHeader
          chartData={chartData}
          selectedToothId={selectedToothId}
          onSelectTooth={handleSelectTooth}
        />
      </section>

      {/* 4. Apple-style Treatment Procedures Ledger Cards */}
      {(() => {
        const displayedItems = filterByTooth && selectedToothId
          ? items.filter((item) => normalizeTooth(item.tooth) === normalizeTooth(selectedToothId))
          : items;

        return (
          <div className={styles.cardsListContainer}>
            <div className={styles.appleCardHeaderRow}>
              <div className={styles.appleCardListTitle}>
                <span className="material-symbols-outlined" style={{ color: 'var(--color-cyan-hover)', fontSize: '18px' }}>
                  list_alt
                </span>
                <span>{t('treatmentPlan.proceduresLedger')} ({displayedItems.length})</span>
                {filterByTooth && (
                  <span className={styles.toothFilterChip} style={{ fontSize: '10.5px', padding: '2px 8px' }}>
                    {t('treatmentPlan.filteredTooth', { id: selectedToothId })}
                  </span>
                )}
              </div>
              <span style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                {t('treatmentPlan.statusPricing')}
              </span>
            </div>

            {!loading && displayedItems.length === 0 && (
              <p style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--color-text-secondary)' }}>
                {selectedPatient ? t('treatmentPlan.empty') : t('treatmentPlan.noPatients')}
              </p>
            )}

            {displayedItems.map((proc) => {
              const isHighlighted = selectedToothId && normalizeTooth(proc.tooth) === normalizeTooth(selectedToothId);
              const isDone = proc.status === 'completed';
              const isInProgress = proc.status === 'in_progress';

              return (
                <div
                  key={proc.step}
                  className={`${styles.appleProcedureCard} ${isHighlighted ? styles.appleProcedureCardHighlighted : ''}`}
                >
                  <div className={styles.cardLeftCol}>
                    <div className={`${styles.appleStepSquircle} ${isDone ? styles.appleStepDone : isInProgress ? styles.appleStepActive : ''}`}>
                      {isDone ? (
                        <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>check</span>
                      ) : (
                        proc.step
                      )}
                    </div>

                    <div className={styles.cardContentGroup}>
                      <div className={styles.cardTitle}>{proc.title}</div>
                      <div className={styles.cardDesc}>{proc.desc}</div>
                      <div className={styles.cardMetaTagsRow}>
                        <button
                          type="button"
                          className={styles.cardToothTag}
                          onClick={() => {
                            const rawTooth = String(proc.tooth || '').replace(/\D/g, '');
                            if (rawTooth) {
                              setSelectedToothId(rawTooth);
                              setShowToothSheet(true);
                            }
                          }}
                          title="Odontogrammada ko'rish"
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: '12px' }}>dentistry</span>
                          <span>{proc.tooth || '—'}</span>
                        </button>
                        <span className={styles.cardDateTag}>
                          <span className="material-symbols-outlined" style={{ fontSize: '13px' }}>calendar_today</span>
                          <span>{formatDay(proc.date)}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className={styles.cardRightCol}>
                    <div className={styles.cardPriceBox}>
                      <span className={styles.cardPriceVal}>{formatUZS(proc.price)}</span>
                    </div>

                    <div
                      className={styles.statusDropdownContainer}
                      ref={openDropdownStep === proc.step ? dropdownRef : null}
                    >
                      <button
                        type="button"
                        className={styles.statusSelectTrigger}
                        disabled={!canEdit || saving}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenDropdownStep((prev) => (prev === proc.step ? null : proc.step));
                        }}
                        title={t('treatmentPlan.status')}
                        aria-haspopup="listbox"
                        aria-expanded={openDropdownStep === proc.step}
                      >
                        <StatusPill status={proc.status} />
                        <span className={`material-symbols-outlined ${styles.triggerChevron}`}>
                          {openDropdownStep === proc.step ? 'expand_less' : 'expand_more'}
                        </span>
                      </button>

                      {openDropdownStep === proc.step && (
                        <div className={styles.statusPopover} onClick={(e) => e.stopPropagation()}>
                          {STATUS_OPTIONS.map((opt) => {
                            const isCurrent = proc.status === opt.key;
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                className={`${styles.popoverOption} ${isCurrent ? styles.popoverOptionActive : ''}`}
                                onClick={() => handleSelectStatus(proc.step, opt.key)}
                              >
                                <span
                                  className={styles.optionDot}
                                  style={{ backgroundColor: opt.dotColor }}
                                />
                                <span className={styles.optionLabel}>{i18n.language === 'en' ? opt.labelEn : opt.labelUz}</span>
                                {isCurrent && (
                                  <span className={`material-symbols-outlined ${styles.optionCheck}`}>
                                    check
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* 5. Total calculation summary card */}
      <div className={styles.totalSummaryCard}>
        <div className={styles.summaryRow}>
          <span>{t('treatmentPlan.totalCost')}</span>
          <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: 'var(--color-text-primary)' }}>
            {formatUZS(totalAmount)}
          </span>
        </div>
        <div className={styles.summaryRow}>
          <span>{t('treatmentPlan.doneAmount')}</span>
          <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: 'var(--color-mint-text)' }}>
            {formatUZS(doneAmount)}
          </span>
        </div>
        <div className={styles.summaryTotalRow}>
          <span>{t('treatmentPlan.remainingWork')}</span>
          <span className={styles.remainingAmount}>
            {formatUZS(remainingAmount)}
          </span>
        </div>
      </div>

      {/* Apple-style Tooth Detail Sheet / Modal */}
      {showToothSheet && selectedToothId && (
        <div className={styles.appleToothModalOverlay} onClick={() => setShowToothSheet(false)}>
          <div className={styles.appleToothCard} onClick={(e) => e.stopPropagation()}>
            <div className={styles.appleToothHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div className={styles.odontogramIconSquircle} style={{ width: '40px', height: '40px' }}>
                  <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 800, fontSize: '15px' }}>
                    #{selectedToothId}
                  </span>
                </div>
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '15.5px', color: 'var(--color-text-primary)' }}>
                    {chartData[selectedToothId]?.name || `${selectedToothId}-tish`}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                    <span
                      style={{
                        fontSize: '10.5px',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        padding: '2px 7px',
                        borderRadius: '9999px',
                        background:
                          chartData[selectedToothId]?.status === 'caries'
                            ? 'rgba(239,68,68,0.15)'
                            : chartData[selectedToothId]?.status === 'treated'
                            ? 'rgba(16,185,129,0.15)'
                            : 'rgba(6,182,212,0.12)',
                        color:
                          chartData[selectedToothId]?.status === 'caries'
                            ? '#EF4444'
                            : chartData[selectedToothId]?.status === 'treated'
                            ? '#10B981'
                            : 'var(--color-cyan-hover)'
                      }}
                    >
                      {t(`odontogram.conditions.${chartData[selectedToothId]?.status || 'healthy'}`)}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className={styles.clearFilterBtn}
                onClick={() => setShowToothSheet(false)}
                style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'rgba(120, 120, 128, 0.12)', justifyContent: 'center' }}
                aria-label="Close"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>close</span>
              </button>
            </div>

            <div className={styles.appleToothBody}>
              <div className={styles.clinicalBox}>
                <div className={styles.clinicalBoxLabel}>
                  <span className="material-symbols-outlined" style={{ fontSize: '15px', color: '#EF4444' }}>
                    medical_services
                  </span>
                  <span>{t('treatmentPlan.clinicalDiagnosis')}</span>
                </div>
                <div className={styles.clinicalBoxText}>
                  {chartData[selectedToothId]?.diagnosis || t('treatmentPlan.notRecorded')}
                </div>
              </div>

              <div className={styles.clinicalBox}>
                <div className={styles.clinicalBoxLabel}>
                  <span className="material-symbols-outlined" style={{ fontSize: '15px', color: 'var(--color-cyan-hover)' }}>
                    assignment
                  </span>
                  <span>{t('treatmentPlan.recommendedTreatmentProtocol')}</span>
                </div>
                <div className={styles.clinicalBoxText}>
                  {chartData[selectedToothId]?.plan || t('treatmentPlan.notRecorded')}
                </div>
              </div>

              <div className={styles.toothItemsStrip}>
                <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--color-text-muted)' }}>
                  {t('treatmentPlan.linkedProcedures')} ({items.filter(item => normalizeTooth(item.tooth) === normalizeTooth(selectedToothId)).length})
                </div>

                {items.filter(item => normalizeTooth(item.tooth) === normalizeTooth(selectedToothId)).length === 0 ? (
                  <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)', padding: '10px 0', fontStyle: 'italic' }}>
                    {t('treatmentPlan.noProceduresLinkedTo')}
                  </div>
                ) : (
                  items.filter(item => normalizeTooth(item.tooth) === normalizeTooth(selectedToothId)).map(proc => (
                    <div key={proc.step} className={styles.toothItemMini}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', fontWeight: 700, color: 'var(--color-cyan-hover)' }}>
                          #{proc.step}
                        </span>
                        <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                          {proc.title}
                        </span>
                      </div>
                      <span style={{ fontVariantNumeric: 'tabular-nums', fontSize: '12px', fontWeight: 700, color: 'var(--color-text-primary)', whiteSpace: 'nowrap' }}>
                        {formatUZS(proc.price)}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className={styles.toothModalTotalBox}>
                <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                  {i18n.language === 'en' ? `Total for Tooth #${selectedToothId}` : `#${selectedToothId} tish bo'yicha jami:`}
                </span>
                <span style={{ fontVariantNumeric: 'tabular-nums', fontSize: '16px', fontWeight: 800, color: 'var(--color-text-primary)' }}>
                  {formatUZS(items.filter(item => normalizeTooth(item.tooth) === normalizeTooth(selectedToothId)).reduce((sum, p) => sum + (Number(p.price) || 0), 0))}
                </span>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setFilterByTooth(true);
                    setShowToothSheet(false);
                  }}
                  style={{
                    flex: 1,
                    height: '42px',
                    borderRadius: '12px',
                    background: 'var(--color-surface-container)',
                    border: '1px solid var(--color-border)',
                    color: 'var(--color-text-primary)',
                    fontFamily: 'var(--font-body)',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  {t('treatmentPlan.filterLedger')}
                </button>
                {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    setNewStep(prev => ({ ...prev, tooth: String(selectedToothId) }));
                    setShowToothSheet(false);
                    setShowAddModal(true);
                  }}
                  style={{
                    flex: 1,
                    height: '42px',
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, #06B6D4 0%, #0891B2 100%)',
                    border: 'none',
                    color: '#fff',
                    fontFamily: 'var(--font-body)',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    boxShadow: '0 2px 8px rgba(6, 182, 212, 0.3)'
                  }}
                >
                  + {t('treatmentPlan.addProcedure')}
                </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Step Modal */}
      {showAddModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(4px)',
            zIndex: 100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
          onClick={() => setShowAddModal(false)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '480px',
              backgroundColor: 'var(--color-surface)',
              borderRadius: '16px',
              padding: '24px',
              border: '1px solid var(--color-border)',
              boxShadow: 'var(--shadow-xl)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 700, marginBottom: '16px', color: 'var(--color-text-primary)' }}>
              {t('treatmentPlan.addStep')}
            </h3>

            <datalist id="plan-services">
              {services.map((s) => <option key={s.id} value={s.name}>{formatUZS(s.price)}</option>)}
            </datalist>
            <form onSubmit={handleAddStep} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontFamily: 'var(--font-mono)', textTransform: 'uppercase', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>
                  {t('treatmentPlan.procedure')}
                </label>
                <input
                  type="text"
                  required
                  placeholder={t('treatmentPlan.eG46Composite')}
                  list="plan-services"
                  value={newStep.title}
                  onChange={(e) => {
                    const title = e.target.value;
                    const service = services.find((s) => s.name === title);
                    setNewStep((prev) => ({ ...prev, title, price: service && !prev.price ? String(service.price) : prev.price }));
                  }}
                  style={{ width: '100%', height: '38px', padding: '0 12px', border: '1px solid var(--color-border)', borderRadius: '8px', background: 'var(--color-surface)', color: 'var(--color-text-primary)' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', fontFamily: 'var(--font-mono)', textTransform: 'uppercase', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>
                  {t('treatmentPlan.protocolDescription')}
                </label>
                <textarea
                  rows={2}
                  placeholder={t('treatmentPlan.clinicalProcedureDetails')}
                  value={newStep.desc}
                  onChange={(e) => setNewStep({ ...newStep, desc: e.target.value })}
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: '8px', background: 'var(--color-surface)', color: 'var(--color-text-primary)' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontFamily: 'var(--font-mono)', textTransform: 'uppercase', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>
                    {t('treatmentPlan.tooth')}
                  </label>
                  <input
                    type="text"
                    value={newStep.tooth}
                    onChange={(e) => setNewStep({ ...newStep, tooth: e.target.value })}
                    style={{ width: '100%', height: '38px', padding: '0 12px', border: '1px solid var(--color-border)', borderRadius: '8px', background: 'var(--color-surface)', color: 'var(--color-text-primary)' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontFamily: 'var(--font-mono)', textTransform: 'uppercase', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>
                    {t('treatmentPlan.cost')} (UZS)
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={newStep.price}
                    onChange={(e) => setNewStep({ ...newStep, price: e.target.value })}
                    style={{ width: '100%', height: '38px', padding: '0 12px', border: '1px solid var(--color-border)', borderRadius: '8px', background: 'var(--color-surface)', color: 'var(--color-text-primary)' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
                <button
                  type="submit"
                  disabled={saving}
                  style={{ flex: 1, height: '40px', background: 'var(--color-cyan)', color: '#FFFFFF', borderRadius: '8px', fontWeight: 600, cursor: 'pointer' }}
                >
                  {t('common.save')}
                </button>
                <button
                  type="button"
                  style={{ height: '40px', padding: '0 16px', background: 'var(--color-surface-container)', color: 'var(--color-text-secondary)', borderRadius: '8px', cursor: 'pointer' }}
                  onClick={() => setShowAddModal(false)}
                >
                  {t('common.cancel')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. Clinical Treatment Plan PDF Preview & Export Modal */}
      {showPdfModal && (
        <div className={styles.pdfModalOverlay} onClick={() => setShowPdfModal(false)}>
          <div className={styles.pdfModalContainer} onClick={(e) => e.stopPropagation()}>
            <div className={styles.pdfModalToolbar}>
              <div className={styles.pdfToolbarTitle}>
                <span className="material-symbols-outlined" style={{ color: 'var(--color-cyan-hover)' }}>
                  description
                </span>
                <span>{t('treatmentPlan.pdf.modalTitle')}</span>
              </div>

              <div className={styles.pdfToolbarActions}>
                <button
                  type="button"
                  className={`${styles.pdfActionBtn} ${styles.pdfPrintBtn}`}
                  onClick={() => window.print()}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                    print
                  </span>
                  <span>{t('treatmentPlan.printOfficialPdf')}</span>
                </button>

                <button
                  type="button"
                  className={`${styles.pdfActionBtn} ${styles.pdfJsonBtn}`}
                  onClick={handleExportExcel}
                  disabled={exportingExcel}
                  title={t('treatmentPlan.downloadTreatmentPlanAs')}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '18px', color: '#10B981' }}>
                    table_view
                  </span>
                  <span>{exportingExcel ? '...' : t('treatmentPlan.exportExcel')}</span>
                </button>

                <button
                  type="button"
                  className={styles.pdfCloseBtn}
                  onClick={() => setShowPdfModal(false)}
                  title={t('common.close')}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                    close
                  </span>
                </button>
              </div>
            </div>

            <div className={styles.pdfModalBody}>
              <div id="clinical-print-sheet" className={styles.pdfSheet}>
                {/* Header */}
                <div className={styles.pdfClinicHeader}>
                  <div className={styles.pdfClinicBrand}>
                    <Logo size={34} animated={false} />
                    <div>
                      <div className={styles.pdfClinicName}>{clinicName}</div>
                      <div className={styles.pdfClinicLicense}>{clinicPhone}</div>
                    </div>
                  </div>

                  <div className={styles.pdfDocMeta}>
                    <div className={styles.pdfDocTitle}>{t('treatmentPlan.pdf.docTitle')}</div>
                    <div>{t('treatmentPlan.document')} <strong>{plan?.id}</strong></div>
                    <div>{t('treatmentPlan.date')}: <strong>{planDate}</strong></div>
                  </div>
                </div>

                {/* Dossier */}
                <div className={styles.pdfDossierGrid}>
                  <div className={styles.pdfDossierCol}>
                    <div className={styles.pdfDossierRow}>
                      <span className={styles.pdfDossierLabel}>{t('treatmentPlan.pdf.patientName')}:</span>
                      <span className={styles.pdfDossierVal}>{selectedPatient?.name}</span>
                    </div>
                    <div className={styles.pdfDossierRow}>
                      <span className={styles.pdfDossierLabel}>ID:</span>
                      <span className={styles.pdfDossierVal}>{selectedPatient?.id}</span>
                    </div>
                    <div className={styles.pdfDossierRow}>
                      <span className={styles.pdfDossierLabel}>{t('treatmentPlan.pdf.phone')}:</span>
                      <span className={styles.pdfDossierVal}>{selectedPatient?.phone ? formatPhone(selectedPatient.phone) : '—'}</span>
                    </div>
                  </div>

                  <div className={styles.pdfDossierCol}>
                    <div className={styles.pdfDossierRow}>
                      <span className={styles.pdfDossierLabel}>{t('treatmentPlan.pdf.doctor')}:</span>
                      <span className={styles.pdfDossierVal}>{planDoctor?.name || '—'}</span>
                    </div>
                    <div className={styles.pdfDossierRow}>
                      <span className={styles.pdfDossierLabel}>{t('treatmentPlan.specialty')}</span>
                      <span className={styles.pdfDossierVal}>{planDoctor?.title || '—'}</span>
                    </div>
                    <div className={styles.pdfDossierRow}>
                      <span className={styles.pdfDossierLabel}>{t('treatmentPlan.diagnosis')}</span>
                      <span className={styles.pdfDossierVal}>{Object.values(chartData).filter((x) => x.diagnosis).map((x) => `${x.id}: ${x.diagnosis}`).join('; ') || '—'}</span>
                    </div>
                  </div>
                </div>

                {/* Procedures Table */}
                <table className={styles.pdfTable}>
                  <thead>
                    <tr>
                      <th style={{ width: '40px' }}>{t('treatmentPlan.pdf.tableStep')}</th>
                      <th>{t('treatmentPlan.pdf.tableProc')}</th>
                      <th style={{ width: '70px' }}>{t('treatmentPlan.pdf.tableTooth')}</th>
                      <th style={{ width: '130px' }}>{t('treatmentPlan.date')}</th>
                      <th style={{ width: '100px' }}>{t('treatmentPlan.status')}</th>
                      <th style={{ width: '120px', textAlign: 'right' }}>{t('treatmentPlan.cost')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeItems.map((item) => (
                      <tr key={item.step}>
                        <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{item.step}</td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{item.title}</div>
                          <div style={{ fontSize: '10.5px', color: '#64748B', marginTop: '2px' }}>{item.desc}</div>
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{item.tooth || '—'}</td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '11px' }}>{formatDay(item.date)}</td>
                        <td>
                          <span style={{ fontSize: '10.5px', fontWeight: 600, color: item.status === 'completed' ? '#059669' : item.status === 'in_progress' ? '#0891B2' : '#64748B' }}>
                            {item.status === 'completed' ? t('treatmentPlan.completed') : item.status === 'in_progress' ? t('treatmentPlan.inProgress') : t('treatmentPlan.scheduled')}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                          {formatUZS(item.price)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Financial Summary */}
                <div className={styles.pdfFinancialSummary}>
                  <div className={styles.pdfSummaryBox}>
                    <div className={styles.pdfSummaryLine}>
                      <span>{t('treatmentPlan.totalCost')}:</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{formatUZS(totalAmount)}</span>
                    </div>
                    <div className={styles.pdfSummaryLine}>
                      <span>{t('treatmentPlan.doneAmount')}:</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: '#059669' }}>{formatUZS(doneAmount)}</span>
                    </div>
                    <div className={styles.pdfSummaryLineTotal}>
                      <span>{t('treatmentPlan.remainingWork')}:</span>
                      <span style={{ fontFamily: 'var(--font-mono)', color: '#0891B2' }}>{formatUZS(remainingAmount)}</span>
                    </div>
                  </div>
                </div>

                {/* Notice */}
                <div className={styles.pdfNotice}>
                  * {t('treatmentPlan.pdf.footerNote')}
                </div>

                {/* Signatures */}
                <div className={styles.pdfSignatures}>
                  <div className={styles.pdfSignCol}>
                    <div className={styles.pdfSignTitle}>{t('treatmentPlan.pdf.doctorSign')}</div>
                    <div className={styles.pdfSignLine}>
                      <span>{planDoctor?.name || ''}</span>
                      <span>(imzo / muhr)</span>
                    </div>
                  </div>

                  <div className={styles.pdfSignCol}>
                    <div className={styles.pdfSignTitle}>{t('treatmentPlan.pdf.patientSign')}</div>
                    <div className={styles.pdfSignLine}>
                      <span>{selectedPatient?.name}</span>
                      <span>(imzo)</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Side Toast Notification */}
      <Toast
        open={toast.open}
        title={toast.title}
        message={toast.message}
        type={toast.type}
        duration={3500}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
