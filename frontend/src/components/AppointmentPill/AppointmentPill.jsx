import React from 'react';
import { useTranslation } from 'react-i18next';
import styles from './AppointmentPill.module.css';

const STATUS_ICONS = { pending: 'schedule', in_progress: 'play_circle', completed: 'check_circle' };

/**
 * Reusable Apple-style Appointment Pill / Card
 * Variants: 'week' | 'day' | 'month' | 'chairs'
 */
export default function AppointmentPill({
  appointment,
  variant = 'week',
  onClick,
  draggable = false,
  onDragStart
}) {
  const { t, i18n } = useTranslation();
  if (!appointment) return null;

  const patientName = appointment.patientName || appointment.patient?.name || 'Noma\'lum bemor';
  const doctorName = appointment.doctorName || '';
  const procedure = appointment.procedure || 'Konsultatsiya';
  const accentColor = appointment.color || 'var(--color-cyan, #06B6D4)';
  const status = appointment.status || 'pending';

  const handleClick = (e) => {
    if (onClick) {
      onClick(e, appointment);
    }
  };

  const handleDragStart = (e) => {
    if (onDragStart) {
      onDragStart(e, appointment.id);
    }
  };

  // Status label helper
  const getStatusLabel = (st) => {
    if (st === 'completed') {
      return t('treatmentPlan.statusLabels.completed') || t('common.completed') || 'Yakunlandi';
    }
    if (st === 'in_progress') {
      return t('treatmentPlan.statusLabels.in_progress') || t('common.inProgress') || 'Jarayonda';
    }
    return t('treatmentPlan.statusLabels.pending') || t('common.pending') || 'Kutilmoqda';
  };

  // Dynamic status styling
  const getStatusStyle = (st) => {
    if (st === 'completed') {
      return {
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        color: '#059669',
        border: '1px solid rgba(16, 185, 129, 0.25)'
      };
    }
    if (st === 'in_progress') {
      return {
        backgroundColor: 'rgba(6, 182, 212, 0.12)',
        color: 'var(--color-cyan-hover, #0891B2)',
        border: '1px solid rgba(6, 182, 212, 0.25)'
      };
    }
    return {
      backgroundColor: 'var(--color-surface-container, #F1F5F9)',
      color: 'var(--color-text-secondary, #475569)',
      border: '1px solid var(--color-border-subtle, #E2E8F0)'
    };
  };

  const renderStatusIcon = () => (
    <span
      className={`material-symbols-outlined ${styles.statusIcon}`}
      data-status={status}
      role="img"
      aria-label={getStatusLabel(status)}
      title={getStatusLabel(status)}
    >
      {STATUS_ICONS[status] || STATUS_ICONS.pending}
    </span>
  );

  // 1. MONTH VIEW VARIANT
  if (variant === 'month') {
    return (
      <div
        className={`${styles.variantMonth} ${styles.tinted}`}
        style={{ '--accent': accentColor }}
        onClick={handleClick}
        title={`${appointment.time} - ${patientName} (${procedure})`}
      >
        {renderStatusIcon()}
        <span className={styles.monthTime}>{appointment.time}</span>
        {appointment.chair && (
          <span className={styles.monthChairBadge}>#{appointment.chair}</span>
        )}
        <span className={styles.monthPatient}>
          {patientName ? patientName.split(' ')[0] : ''}
        </span>
      </div>
    );
  }

  // 2. DAY VIEW VARIANT (Detailed)
  if (variant === 'day') {
    return (
      <div
        className={`${styles.pillBase} ${styles.variantDay} ${styles.tinted}`}
        onClick={handleClick}
        style={{ '--accent': accentColor }}
      >
        <div className={styles.dayApptHeaderRow}>
          <span className={styles.dayApptTimeBadge}>
            <span className="material-symbols-outlined" style={{ fontSize: '14px', color: 'var(--color-cyan)' }}>
              schedule
            </span>
            {appointment.time} ({appointment.duration || 45} {t('common.min')})
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {appointment.chair && (
              <span className={styles.dayApptChairBadge}>#{appointment.chair}</span>
            )}
            <span className={styles.dayApptStatusPill} style={getStatusStyle(status)}>
              {getStatusLabel(status)}
            </span>
          </div>
        </div>

        <div className={styles.dayApptPatientRow}>
          <div className={styles.dayApptPatientName}>
            <span>{patientName}</span>
            {(appointment.patientId || appointment.patient?.id) && (
              <span className={styles.dayApptPatientId}>{appointment.patientId || appointment.patient?.id}</span>
            )}
          </div>
        </div>

        <div className={styles.dayApptProcedureBadge}>
          <span className="material-symbols-outlined" style={{ fontSize: '15px', color: 'var(--color-cyan)' }}>
            dentistry
          </span>
          <span>{procedure}</span>
        </div>

        <div className={styles.dayApptFooterRow}>
          <div className={styles.dayApptDoctorInfo}>
            <div className={styles.dayApptDoctorAvatar} style={{ backgroundColor: accentColor }}>
              {doctorName ? doctorName.replace(/^Dr\.\s*/, '').charAt(0) : 'D'}
            </div>
            <span className={styles.dayApptDoctorName}>{doctorName}</span>
          </div>

          <span className={styles.dayApptActionLink}>
            <span>{t('calendar.patientCard') || 'Bemor kartasi'}</span>
            <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>
              arrow_forward
            </span>
          </span>
        </div>
      </div>
    );
  }

  // 3. CHAIRS / OPERATORIES VARIANT (Apple Pastel Pill)
  if (variant === 'chairs') {
    return (
      <div
        className={`${styles.pillBase} ${styles.variantChairs} ${styles.tinted}`}
        onClick={handleClick}
        style={{ '--accent': accentColor }}
        title={`Kreslo #${appointment.chair || '—'} • ${patientName}`}
      >
        <div className={styles.chairsHeader}>
          <span className={styles.chairsTimeBadge}>
            <span className="material-symbols-outlined" style={{ fontSize: '12px', color: accentColor }}>
              schedule
            </span>
            {appointment.time}
          </span>
          <span className={styles.chairsStatusPill} style={getStatusStyle(status)}>
            {getStatusLabel(status)}
          </span>
        </div>

        <div className={styles.chairsPatientName}>{patientName}</div>
        <div className={styles.chairsProcedure}>{procedure}</div>

        <div className={styles.chairsFooter}>
          <div className={styles.chairsDoctorPill}>
            <div className={styles.chairsDoctorAvatar} style={{ backgroundColor: accentColor }}>
              {doctorName ? doctorName.replace(/^Dr\.\s*/, '').charAt(0) : 'D'}
            </div>
            <span>{doctorName ? doctorName.replace(/^Dr\.\s*/, '') : ''}</span>
          </div>

          <span className={styles.chairsDurationTag}>
            ⏱ {appointment.duration || 45} {t('common.min')}
          </span>
        </div>
      </div>
    );
  }

  // 4. WEEK VIEW VARIANT (Default)
  return (
    <div
      className={`${styles.pillBase} ${styles.variantWeek} ${styles.tinted}`}
      draggable={draggable}
      onDragStart={handleDragStart}
      onClick={handleClick}
      style={{ '--accent': accentColor }}
      title={`${patientName} • ${getStatusLabel(status)}`}
    >
      <div className={styles.weekHeader}>
        <span className={styles.weekTime}>{appointment.time}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          {appointment.chair && (
            <span className={styles.weekChairBadge}>#{appointment.chair}</span>
          )}
          {renderStatusIcon()}
        </div>
      </div>
      <div className={styles.weekPatient}>{patientName}</div>
      <div className={styles.weekProcedure}>{procedure}</div>
      <div className={styles.weekDoctorTag}>{doctorName}</div>
    </div>
  );
}
