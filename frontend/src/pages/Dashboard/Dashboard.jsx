import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../hooks/useApi';
import { appointmentsApi } from '../../api/appointmentsApi';
import { financeApi } from '../../api/financeApi';
import StatCard from '../../components/StatCard/StatCard';
import StatusPill from '../../components/StatusPill/StatusPill';
import SkeletonLoader from '../../components/SkeletonLoader/SkeletonLoader';
import { usePageMeta } from '../../hooks/usePageMeta';
import styles from './Dashboard.module.css';

const DAY_LABELS = {
  uz: ['Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan', 'Yak'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
};

const isoDay = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Monday to Sunday of the current week as YYYY-MM-DD. */
function getWeekDates() {
  const now = new Date();
  return Array.from({ length: 7 }, (_, idx) =>
    isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) + idx))
  );
}

function shortMoney(value) {
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (value > 0) return `${Math.round(value / 1000)}K`;
  return '0';
}

function getWeeklyChartData(lang, appointments, week, isFinanceUser) {
  const today = isoDay(new Date());
  const values = getWeekDates().map((date) => ({
    date,
    value: isFinanceUser
      ? Number(week?.find((d) => d.date === date)?.revenue) || 0
      : appointments.filter((a) => a.date === date && a.status !== 'cancelled').length
  }));
  const max = Math.max(...values.map((v) => v.value), 1);

  return values.map(({ date, value }, idx) => {
    const amount = isFinanceUser
      ? `${value.toLocaleString()} ${lang === 'uz' ? "so'm" : 'UZS'}`
      : `${value} ${lang === 'uz' ? 'ta qabul' : 'appointments'}`;
    return {
      day: DAY_LABELS[lang][idx],
      value: isFinanceUser ? shortMoney(value) : String(value),
      tooltip: `${date}: ${amount}`,
      heightPercent: value > 0 ? Math.max(16, (value / max) * 100) : 8,
      isToday: date === today
    };
  });
}

const loadWeekAppointments = () => {
  const week = getWeekDates();
  return appointmentsApi.getAll({ dateFrom: week[0], dateTo: week[6] });
};
const loadFinanceStats = () => financeApi.getStats('this_month', { weekly: true });

import { useAuth } from '../../hooks/useAuth';

export default function Dashboard() {
  const { t, i18n } = useTranslation();
  usePageMeta(t('nav.dashboard') || 'Boshqaruv Paneli', "DentUz stomatologiya klinikasi asosiy boshqaruv paneli: kunlik qabullar, tushumlar va kreslolar bandligi.");
  const navigate = useNavigate();
  const { user, canAccess, hasRole } = useAuth();
  const isFinanceUser = canAccess('finance');
  const canSchedule = canAccess('calendar');
  const canSeeAppointments = canSchedule || canAccess('patients');
  const { data: weekAppointments, loading: loadingAppointments, error: appointmentsError } =
    useApi(loadWeekAppointments, [], canSeeAppointments);
  const { data: financeStats, loading: loadingFinance, error: financeError } =
    useApi(loadFinanceStats, null, isFinanceUser);
  const loading = loadingAppointments || loadingFinance;
  const loadError = appointmentsError || financeError;
  const lang = i18n.language?.startsWith('en') ? 'en' : 'uz';
  const appointments = React.useMemo(() => {
    const date = isoDay(new Date());
    return weekAppointments.filter((a) => a.date === date && a.status !== 'cancelled');
  }, [weekAppointments]);

  const today = new Date();

  // Manual Uzbek date format (uz-UZ locale outputs "M09" bug in some browsers)
  const formatDateUz = (d) => {
    const months = [
      'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun',
      'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'
    ];
    const days = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
    return `${d.getDate()}-${months[d.getMonth()]}, ${d.getFullYear()} — ${days[d.getDay()]}`;
  };
  const formatDateEn = (d) => d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const formattedToday = i18n.language === 'uz' ? formatDateUz(today) : formatDateEn(today);

  const weeklyData = React.useMemo(
    () => getWeeklyChartData(lang, weekAppointments, financeStats?.week, isFinanceUser),
    [lang, weekAppointments, financeStats, isFinanceUser]
  );

  const clinicChairsCount = user?.chairsCount || 1;

  const chairs = React.useMemo(() => {
    const list = [];
    for (let i = 1; i <= clinicChairsCount; i++) {
      // The patient being treated now, otherwise the next one booked for this chair
      const booked = appointments.filter((a) => parseInt(a.chair, 10) === i);
      const chairApt = booked.find((a) => a.status === 'in_progress') || booked.find((a) => a.status === 'pending');

      if (chairApt) {
        const isActive = chairApt.status === 'in_progress';
        const isReserved = chairApt.status === 'pending';
        list.push({
          id: i,
          label: `${t('dashboard.chair')} #${i}`,
          status: isActive ? 'active' : isReserved ? 'reserved' : 'idle',
          patientName: chairApt.patientName || chairApt.patient?.name || t('dashboard.inTreatment'),
          procedure: chairApt.procedure ? `${chairApt.procedure} ${chairApt.time ? `(${chairApt.time})` : ''}` : t('dashboard.inTreatment'),
          doctorName: chairApt.doctorName,
          color: isActive ? '#10B981' : '#3B82F6',
          statusText: isActive ? t('dashboard.inTreatment') : t('dashboard.queued')
        });
      } else {
        list.push({
          id: i,
          label: `${t('dashboard.chair')} #${i}`,
          status: 'idle',
          patientName: null,
          procedure: null,
          doctorName: null,
          color: '#94A3B8',
          statusText: t('dashboard.chairIdle') || t('dashboard.available')
        });
      }
    }
    return list;
  }, [clinicChairsCount, appointments, i18n.language, t]);

  // Aniq va uyg'unlashgan hisoblagichlar
  const todayCount = appointments?.length || 0;
  const inProgressCount = appointments?.filter(a => a.status === 'in_progress').length || 0;
  const pendingCount = appointments?.filter(a => a.status === 'pending').length || 0;
  const completedCount = appointments?.filter(a => a.status === 'completed').length || 0;

  const doctorGreetingName = user?.shortName || user?.name || (i18n.language === 'uz' ? 'Shifokor' : 'Doctor');

  return (
    <div className={styles.pageContainer}>
      {/* 1. Greeting Section (2.2 To'liq tilga moslashtirilgan) */}
      <section className={styles.greetingSection}>
        <div>
          <h1 className={styles.greetingTitle}>
            {t('dashboard.greeting', { name: doctorGreetingName })}
          </h1>
          <p className={styles.greetingSubtext}>
            {formattedToday}
            {canSeeAppointments && (
              <>
                {' '}<span style={{ margin: '0 6px', opacity: 0.4 }}>•</span>{' '}
                {i18n.language === 'uz'
                  ? `Bugun ${todayCount} ta qabul rejalashtirilgan`
                  : `${todayCount} appointments scheduled for today`}
              </>
            )}
          </p>
        </div>
      </section>

      {/* 2. Quick Action Buttons Bar */}
      <section className={styles.quickActionsRow}>
        {canAccess('patients') && !hasRole('nurse') && (
        <div
          className={styles.quickActionBtn}
          style={{ '--btn-idx': 0, '--btn-accent': '#10B981', '--btn-accent-bg': 'rgba(16,185,129,0.12)' }}
          onClick={() => navigate('/patients')}
          role="button"
          tabIndex={0}
        >
          <div className={styles.quickActionIconBox} style={{ color: '#10B981', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.25)' }}>
            <span className="material-symbols-outlined">person_add</span>
          </div>
          <div className={styles.quickActionTextGroup}>
            <span className={styles.quickActionTitle}>{t('patients.newPatient')}</span>
            <span className={styles.quickActionSub}>{t('dashboard.registration')}</span>
          </div>
        </div>
        )}

        {canSchedule && (
        <div
          className={styles.quickActionBtn}
          style={{ '--btn-idx': 1, '--btn-accent': '#3B82F6', '--btn-accent-bg': 'rgba(59,130,246,0.12)' }}
          onClick={() => navigate('/calendar')}
          role="button"
          tabIndex={0}
        >
          <div className={styles.quickActionIconBox} style={{ color: '#3B82F6', background: 'rgba(59,130,246,0.12)', border: '1px solid rgba(59,130,246,0.25)' }}>
            <span className="material-symbols-outlined">calendar_today</span>
          </div>
          <div className={styles.quickActionTextGroup}>
            <span className={styles.quickActionTitle}>{t('calendar.newAppointment')}</span>
            <span className={styles.quickActionSub}>{t('dashboard.addToSchedule')}</span>
          </div>
        </div>
        )}

        {isFinanceUser ? (
          <div
            className={styles.quickActionBtn}
            style={{ '--btn-idx': 2, '--btn-accent': '#F59E0B', '--btn-accent-bg': 'rgba(245,158,11,0.12)' }}
            onClick={() => navigate('/finance')}
            role="button"
            tabIndex={0}
          >
            <div className={styles.quickActionIconBox} style={{ color: '#F59E0B', background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.25)' }}>
              <span className="material-symbols-outlined">receipt_long</span>
            </div>
            <div className={styles.quickActionTextGroup}>
              <span className={styles.quickActionTitle}>{t('finance.title')}</span>
              <span className={styles.quickActionSub}>{t('dashboard.billingLedger')}</span>
            </div>
          </div>
        ) : canAccess('treatment') && (
          <div
            className={styles.quickActionBtn}
            style={{ '--btn-idx': 2, '--btn-accent': '#06B6D4', '--btn-accent-bg': 'rgba(6,182,212,0.12)' }}
            onClick={() => navigate('/treatment-plan')}
            role="button"
            tabIndex={0}
          >
            <div className={styles.quickActionIconBox} style={{ color: '#06B6D4', background: 'rgba(6,182,212,0.12)', border: '1px solid rgba(6,182,212,0.25)' }}>
              <span className="material-symbols-outlined">assignment</span>
            </div>
            <div className={styles.quickActionTextGroup}>
              <span className={styles.quickActionTitle}>{i18n.language === 'uz' ? 'Davolash rejalari' : 'Treatment Plans'}</span>
              <span className={styles.quickActionSub}>{i18n.language === 'uz' ? 'Muolajalar ketma-ketligi' : 'Procedures workflow'}</span>
            </div>
          </div>
        )}

        {canAccess('treatment') && (
        <div
          className={styles.quickActionBtn}
          style={{ '--btn-idx': 3, '--btn-accent': '#8B5CF6', '--btn-accent-bg': 'rgba(139,92,246,0.12)' }}
          onClick={() => navigate('/treatment-plan')}
          role="button"
          tabIndex={0}
        >
          <div className={styles.quickActionIconBox} style={{ color: '#8B5CF6', background: 'rgba(139,92,246,0.12)', border: '1px solid rgba(139,92,246,0.25)' }}>
            <span className="material-symbols-outlined">dentistry</span>
          </div>
          <div className={styles.quickActionTextGroup}>
            <span className={styles.quickActionTitle}>{t('odontogram.title')}</span>
            <span className={styles.quickActionSub}>{t('dashboard.32ToothChart')}</span>
          </div>
        </div>
        )}
      </section>

      {/* 4. Dental Chairs Real-time Status (2.3 Dinamik 7+ kreslolar) */}
      {canSeeAppointments && <section className={styles.chairsSection}>
        <div className={styles.sectionHeader}>
          <div className={styles.sectionTitleGroup}>
            <span className="material-symbols-outlined" style={{ color: 'var(--color-cyan-hover)' }}>
              airline_seat_recline_normal
            </span>
            <h2 className={styles.sectionTitle}>{t('dashboard.chairOccupancy')}</h2>
            <span style={{ fontSize: '11px', color: 'var(--color-cyan)', fontWeight: 600, background: 'rgba(6, 182, 212, 0.12)', padding: '2px 8px', borderRadius: '12px' }}>
              {clinicChairsCount} {t('dashboard.operatories')}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontFamily: 'var(--font-body)', fontSize: '11px', color: 'var(--color-text-secondary)' }}>
              {i18n.language === 'uz'
                ? `Band: ${chairs.filter(c => c.status === 'active').length} • Navbatda: ${chairs.filter(c => c.status === 'reserved').length} • Bo'sh: ${chairs.filter(c => c.status === 'idle').length}`
                : `In Use: ${chairs.filter(c => c.status === 'active').length} • Reserved: ${chairs.filter(c => c.status === 'reserved').length} • Ready: ${chairs.filter(c => c.status === 'idle').length}`}
            </span>
          </div>
        </div>

        <div className={styles.chairsGrid}>
          {chairs.map((chair, idx) => {
            const isActive = chair.status === 'active';
            const isReserved = chair.status === 'reserved';
            const isIdle = chair.status === 'idle';

            return (
              <div
                key={chair.id}
                className={`${styles.chairTile} ${
                  isActive
                    ? styles.chairTileActive
                    : isReserved
                    ? styles.chairTileReserved
                    : styles.chairTileIdle
                }`}
                style={{ '--chair-idx': idx }}
                onClick={() => {
                  if (isIdle && canSchedule) {
                    navigate('/calendar', { state: { openNewModal: true, chair: chair.id } });
                  }
                }}
              >
                <div className={styles.chairTop}>
                  <span className={styles.chairNum}>{chair.label}</span>
                  <span
                    className={`${styles.chairStatusBadge} ${
                      isActive
                        ? styles.badgeActive
                        : isReserved
                        ? styles.badgeReserved
                        : styles.badgeIdle
                    }`}
                  >
                    <span
                      className={`${styles.applePulseDot} ${
                        isActive
                          ? styles.applePulseDotActive
                          : isReserved
                          ? styles.applePulseDotReserved
                          : styles.applePulseDotIdle
                      }`}
                      aria-hidden="true"
                    />
                    {chair.statusText}
                  </span>
                </div>

                {isIdle && !canSchedule ? (
                  <div className={styles.chairIdleHint}>{t('dashboard.available')}</div>
                ) : isIdle ? (
                  <div className={styles.chairIdleActionArea}>
                    <button
                      type="button"
                      className={styles.chairAddBtn}
                      title={t('dashboard.addAptChair', { chair: chair.id })}
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate('/calendar', { state: { openNewModal: true, chair: chair.id } });
                      }}
                      aria-label={`Yangi qabul qo'shish, kreslo #${chair.id}`}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>
                        add
                      </span>
                    </button>
                    <span className={styles.chairIdleHint}>
                      {t('dashboard.scheduleAppointment')}
                    </span>
                  </div>
                ) : (
                  <div className={styles.chairBody}>
                    <div className={styles.chairPatientName} title={chair.patientName}>
                      <span
                        className="material-symbols-outlined"
                        style={{
                          fontSize: '15px',
                          color: isReserved ? '#3B82F6' : 'var(--color-cyan-hover)'
                        }}
                      >
                        {isReserved ? 'schedule' : 'person'}
                      </span>
                      <span>{chair.patientName}</span>
                    </div>
                    <div className={styles.chairProcedureText} title={chair.procedure}>
                      {chair.procedure}
                    </div>
                    {chair.doctorName && (
                      <div className={styles.chairDoctorSub}>
                        <span className="material-symbols-outlined" style={{ fontSize: '13px' }}>
                          dentistry
                        </span>
                        <span>{chair.doctorName}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>}

      {loadError && <p role="alert" style={{ color: 'var(--color-danger)', fontSize: '13px' }}>{loadError}</p>}

      {/* 5. Main Grid: Appointments & Stats */}
      <section className={styles.mainGrid} style={canSeeAppointments ? undefined : { gridTemplateColumns: 'minmax(0, 1fr)' }}>
        {/* LEFT COLUMN: Bugungi qabullar (2.1 Mutlaq sinxronizatsiya) */}
        {canSeeAppointments && <div className={styles.appointmentsCard}>
          <div className={styles.cardHeader}>
            <div className={styles.headerTitleWrapper}>
              <h2 className={styles.headerTitle}>{t('dashboard.quickAppointments')}</h2>
              <span className={styles.headerDot} />
            </div>
            <span className={styles.patientCountBadge}>
              {loading ? '...' : `${todayCount} ${t('dashboard.patients')}`}
            </span>
          </div>

          {loading ? (
            <SkeletonLoader type="table" count={6} />
          ) : todayCount === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 16px', color: 'var(--color-text-secondary)' }}>
              <span className="material-symbols-outlined" style={{ fontSize: '42px', opacity: 0.45, marginBottom: '8px', color: 'var(--color-cyan)' }}>
                event_available
              </span>
              <p style={{ fontSize: '14px', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                {t('dashboard.noAppointmentsScheduledFor')}
              </p>
              <button
                type="button"
                onClick={() => navigate('/calendar')}
                style={{
                  marginTop: '12px',
                  padding: '8px 16px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--color-cyan)',
                  color: '#fff',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 600
                }}
              >
                {t('dashboard.scheduleAppointment_1')}
              </button>
            </div>
          ) : (
            <div className={styles.appointmentList}>
              {appointments?.map((apt, idx) => {
                const isActive = apt.status === 'in_progress';
                return (
                  <div
                    key={apt.id}
                    className={`${styles.appointmentItem} ${
                      isActive ? styles.appointmentItemActive : ''
                    }`}
                    style={{ '--apt-idx': idx }}
                    onClick={() => navigate(`/patients/${apt.patientId.replace('P-', '')}`)}
                  >
                    <div className={styles.itemLeft}>
                      <span
                        className={`${styles.itemTime} ${
                          isActive ? styles.itemTimeActive : ''
                        }`}
                      >
                        {apt.time}
                      </span>
                      <div className={styles.patientInfo}>
                        <span className={styles.patientName}>{apt.patientName}</span>
                        <span className={styles.procedureName}>{apt.procedure}</span>
                      </div>
                    </div>

                    <StatusPill status={apt.status} />
                  </div>
                );
              })}
            </div>
          )}
        </div>}

        {/* RIGHT COLUMN: Stacked Stat Cards + Weekly Dynamic Chart */}
        <div className={styles.statsColumn}>
          {loading ? (
            <SkeletonLoader type="stat" count={3} direction="vertical" />
          ) : isFinanceUser ? (
            <>
              {canSeeAppointments && <StatCard
                label={t('dashboard.todayStats')}
                value={String(todayCount)}
                subtext={
                  i18n.language === 'uz'
                    ? `${inProgressCount} ta jarayonda, ${pendingCount} ta navbatda`
                    : `${inProgressCount} in progress, ${pendingCount} waiting`
                }
                icon="groups"
              />}
              <StatCard
                label={t('dashboard.todaySRevenue')}
                value={Number(financeStats?.todayRevenue || 0).toLocaleString()}
                unit={t('common.som')}
                subtext={lang === 'uz' ? 'Bugungi kassa tushumi' : "Today's revenue"}
                isMono={true}
                icon="payments"
              />
              <StatCard
                label={t('dashboard.pendingReceivables')}
                value={Number(financeStats?.pendingPayments || 0).toLocaleString()}
                unit={t('common.som')}
                subtext={financeStats?.pendingPayments ? t('dashboard.balanceDueOnActive') : (i18n.language === 'uz' ? "Qarzdorliklar mavjud emas" : "No debt")}
                isMono={true}
                icon="pending"
              />
            </>
          ) : (
            <>
              <StatCard
                label={t('dashboard.todayStats')}
                value={String(todayCount)}
                subtext={
                  i18n.language === 'uz'
                    ? `${inProgressCount} ta jarayonda, ${pendingCount} ta navbatda`
                    : `${inProgressCount} in progress, ${pendingCount} waiting`
                }
                icon="groups"
              />
              <StatCard
                label={i18n.language === 'uz' ? "Bajarilgan muolajalar" : "Completed Procedures"}
                value={String(completedCount)}
                subtext={i18n.language === 'uz' ? "Bugun yakunlangan qabullar" : "Procedures completed today"}
                icon="check_circle"
              />
              <StatCard
                label={i18n.language === 'uz' ? "Kutilayotgan navbat" : "Waiting Queue"}
                value={String(pendingCount)}
                subtext={i18n.language === 'uz' ? "Qabulga tayyor bemorlar" : "Patients waiting for turn"}
                icon="hourglass_top"
              />
            </>
          )}

          {/* 7-day Dynamic Inflow/Workload Chart */}
          <div className={styles.chartCard}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '14px', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                  {isFinanceUser
                    ? t('dashboard.weeklyRevenue')
                    : (i18n.language === 'uz' ? "Haftalik qabullar monitoringi" : "Weekly Appointments Monitoring")}
                </h3>
                <span style={{ fontSize: '11px', color: 'var(--color-text-secondary)' }}>
                  {isFinanceUser
                    ? (financeStats?.monthlyRevenue ? `${Number(financeStats.monthlyRevenue).toLocaleString()} ${t('common.som')} (${lang === 'uz' ? 'oylik' : 'this month'})` : (i18n.language === 'uz' ? "Haftalik tushum dinamikasi" : "Weekly revenue dynamics"))
                    : (i18n.language === 'uz' ? "Hafta davomidagi qabullar taqsimoti" : "Weekly appointments load")}
                </span>
              </div>
              <span className="material-symbols-outlined" style={{ color: 'var(--color-cyan-hover)', fontSize: '20px' }}>
                {isFinanceUser ? 'trending_up' : 'monitoring'}
              </span>
            </div>

            <div className={styles.chartBarsContainer}>
              {weeklyData.map((item, idx) => (
                <div
                  key={item.day}
                  className={styles.chartBarCol}
                  style={{ '--bar-idx': idx }}
                >
                  <span className={styles.chartValTooltip}>
                    {item.value} {(!isFinanceUser && i18n.language === 'uz') ? 'ta' : ''}
                  </span>
                  <div className={styles.chartBarTrack}>
                    <div
                      className={`${styles.chartBarFill} ${item.isToday ? styles.chartBarFillToday : ''}`}
                      style={{ height: `${item.heightPercent}%` }}
                      title={item.tooltip}
                    />
                  </div>
                  <span className={styles.chartDayLabel}>{item.day}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
