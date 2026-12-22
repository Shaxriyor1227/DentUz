import React, { memo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './Odontogram.module.css';

// FDI Layout coordinate definitions
// Upper Row: Quadrant 1 (18..11) | Quadrant 2 (21..28)
// Lower Row: Quadrant 4 (48..41) | Quadrant 3 (31..38)

const UPPER_TEETH = [
  // Quadrant 1 (Right): 18 down to 11
  { id: '18', x: 18, w: 42, label: '18' },
  { id: '17', x: 66, w: 42, label: '17' },
  { id: '16', x: 114, w: 44, label: '16' },
  { id: '15', x: 164, w: 38, label: '15' },
  { id: '14', x: 208, w: 38, label: '14' },
  { id: '13', x: 252, w: 38, label: '13' },
  { id: '12', x: 296, w: 38, label: '12' },
  { id: '11', x: 340, w: 38, label: '11' },
  // Quadrant 2 (Left): 21 up to 28
  { id: '21', x: 442, w: 38, label: '21' },
  { id: '22', x: 486, w: 38, label: '22' },
  { id: '23', x: 530, w: 38, label: '23' },
  { id: '24', x: 574, w: 38, label: '24' },
  { id: '25', x: 618, w: 38, label: '25' },
  { id: '26', x: 662, w: 44, label: '26' },
  { id: '27', x: 712, w: 42, label: '27' },
  { id: '28', x: 760, w: 42, label: '28' }
];

const LOWER_TEETH = [
  // Quadrant 4 (Right): 48 down to 41
  { id: '48', x: 18, w: 42, label: '48' },
  { id: '47', x: 66, w: 42, label: '47' },
  { id: '46', x: 114, w: 44, label: '46' },
  { id: '45', x: 164, w: 38, label: '45' },
  { id: '44', x: 208, w: 38, label: '44' },
  { id: '43', x: 252, w: 38, label: '43' },
  { id: '42', x: 296, w: 38, label: '42' },
  { id: '41', x: 340, w: 38, label: '41' },
  // Quadrant 3 (Left): 31 up to 38
  { id: '31', x: 442, w: 38, label: '31' },
  { id: '32', x: 486, w: 38, label: '32' },
  { id: '33', x: 530, w: 38, label: '33' },
  { id: '34', x: 574, w: 38, label: '34' },
  { id: '35', x: 618, w: 38, label: '35' },
  { id: '36', x: 662, w: 44, label: '36' },
  { id: '37', x: 712, w: 42, label: '37' },
  { id: '38', x: 760, w: 42, label: '38' }
];

const STATUS_COLORS = {
  healthy: { fill: 'var(--color-surface, #FFFFFF)', stroke: 'var(--color-border, #94A3B8)' },
  caries: { fill: 'var(--color-danger-bg)', stroke: 'var(--color-danger)' },
  treated: { fill: 'var(--color-success-bg)', stroke: 'var(--color-success)' },
  // Royal Blue (#2563EB) — sof yorqin ko'k; implant (#06B6D4), warning (#F59E0B) va endo (#8B5CF6) bilan chalkashmasligi uchun
  crown: { fill: 'var(--color-info-bg)', stroke: '#2563EB' },
  missing: { fill: 'var(--color-surface-container-low, #F8FAFC)', stroke: 'var(--color-border, #94A3B8)', dash: '4,3' }
};

// High-performance memoized tooth SVG node:
// Clicking or updating one tooth re-renders ONLY this SVG element!
const ToothSvgNode = memo(
  function ToothSvgNode({ toothConfig, toothData, isSelected, isUpper, onSelect }) {
    const { id, x, w, label } = toothConfig;
    const y = isUpper ? 24 : 142;
    const h = 50;
    const status = toothData?.status || 'healthy';
    const styling = STATUS_COLORS[status] || STATUS_COLORS.healthy;

    // 5 anatomical surfaces polygons (Occlusal center, Top, Bottom, Left, Right)
    const inset = 11;
    const cx1 = x + inset;
    const cx2 = x + w - inset;
    const cy1 = y + inset;
    const cy2 = y + h - inset;

    const handleClick = () => {
      if (onSelect) onSelect(id);
    };

    return (
      <g
        className={styles.toothNode}
        onClick={handleClick}
        transform={isSelected ? `translate(0, ${isUpper ? -2 : 2}) scale(1.02)` : undefined}
        style={{ transformOrigin: `${x + w / 2}px ${y + h / 2}px` }}
      >
        {/* Selection Halo */}
        {isSelected && (
          <rect
            x={x - 3}
            y={y - 3}
            width={w + 6}
            height={h + 6}
            rx={8}
            fill="none"
            stroke="var(--color-cyan)"
            strokeWidth="2.5"
            opacity="0.95"
          />
        )}

        {/* Tooth Outer Frame */}
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          rx={6}
          fill={status === 'missing' ? 'var(--color-surface-container-low, #F8FAFC)' : 'var(--color-surface, #FFFFFF)'}
          stroke={isSelected ? 'var(--color-cyan)' : styling.stroke}
          strokeWidth={isSelected ? 2 : status === 'missing' ? 1.5 : 1}
          strokeDasharray={styling.dash}
        />

        {status === 'missing' ? (
          /* Missing / Extracted Tooth: Diagonal Cross (X) for non-color dependent indicator */
          <g opacity="0.65">
            <line
              x1={x + 6}
              y1={y + 6}
              x2={x + w - 6}
              y2={y + h - 6}
              stroke="var(--color-text-secondary, #64748B)"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <line
              x1={x + w - 6}
              y1={y + 6}
              x2={x + 6}
              y2={y + h - 6}
              stroke="var(--color-text-secondary, #64748B)"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>
        ) : (
          <>
            {/* Surface 1: Top (Buccal / Vestibular) */}
            <polygon
              className={styles.toothSurface}
              points={`${x},${y} ${x + w},${y} ${cx2},${cy1} ${cx1},${cy1}`}
              fill={styling.fill}
              stroke="var(--color-border, #CBD5E1)"
              strokeWidth="0.75"
            />

            {/* Surface 2: Bottom (Lingual / Palatal) */}
            <polygon
              className={styles.toothSurface}
              points={`${cx1},${cy2} ${cx2},${cy2} ${x + w},${y + h} ${x},${y + h}`}
              fill={styling.fill}
              stroke="var(--color-border, #CBD5E1)"
              strokeWidth="0.75"
            />

            {/* Surface 3: Left (Mesial / Distal) */}
            <polygon
              className={styles.toothSurface}
              points={`${x},${y} ${cx1},${cy1} ${cx1},${cy2} ${x},${y + h}`}
              fill={styling.fill}
              stroke="var(--color-border, #CBD5E1)"
              strokeWidth="0.75"
            />

            {/* Surface 4: Right (Distal / Mesial) */}
            <polygon
              className={styles.toothSurface}
              points={`${x + w},${y} ${x + w},${y + h} ${cx2},${cy2} ${cx2},${cy1}`}
              fill={styling.fill}
              stroke="var(--color-border, #CBD5E1)"
              strokeWidth="0.75"
            />

            {/* Surface 5: Center (Occlusal / Incisal Table) */}
            <polygon
              className={styles.toothSurface}
              points={`${cx1},${cy1} ${cx2},${cy1} ${cx2},${cy2} ${cx1},${cy2}`}
              fill={styling.fill}
              stroke="var(--color-border, #CBD5E1)"
              strokeWidth="0.75"
            />
          </>
        )}

        {/* Tooth FDI Number Indicator */}
        <text
          x={x + w / 2}
          y={isUpper ? y - 6 : y + h + 14}
          textAnchor="middle"
          fontSize="13"
          fontFamily="var(--font-mono)"
          fontWeight={isSelected ? '700' : '500'}
          fill={isSelected ? 'var(--color-cyan)' : status === 'caries' ? 'var(--color-danger)' : status === 'missing' ? '#94A3B8' : 'var(--color-text-secondary, #64748B)'}
          opacity={status === 'missing' ? 0.7 : 1}
        >
          {label}
        </text>
      </g>
    );
  },
  (prev, next) =>
    prev.toothData === next.toothData &&
    prev.isSelected === next.isSelected &&
    prev.toothConfig === next.toothConfig
);

export default function Odontogram({
  chartData = {},
  selectedToothId = '16',
  onSelectTooth,
  onUpdateStatus,
  hideHeader = false
}) {
  const { t, i18n } = useTranslation();
  const handleSelect = useCallback(
    (toothId) => {
      if (onSelectTooth) {
        onSelectTooth(toothId);
      }
    },
    [onSelectTooth]
  );

  return (
    <div className={`${styles.odontogramContainer} ${hideHeader ? styles.embedded : ''}`}>
      {/* Top Header Row */}
      {!hideHeader && (
        <div className={styles.headerRow}>
          <div>
            <h2 className={styles.title}>{t('odontogram.title')}</h2>
            <p className={styles.subtitle}>
              {t('odontogram.subtitle')}
            </p>
          </div>
        </div>
      )}

      {/* Arch Visualizer Frame: Contains Headers, 32-Teeth SVG, and Legend */}
      <div className={styles.archFrame}>
        {/* Upper Arch (Maxilla) Header Row */}
        <div className={styles.archHeader}>
          <div className={styles.archHeaderGroup}>
            <span className={styles.archTitle}>{t('odontogram.upperJaw')}</span>
            <span className={styles.quadrantBadge}>{t('odontogram.quadrant1')}</span>
          </div>
          <div className={styles.archHeaderGroup}>
            <span className={styles.quadrantBadge}>{t('odontogram.quadrant2')}</span>
            <span className={styles.fdiTag}>{t('odontogram.fdiStandard')}</span>
          </div>
        </div>

        <p className={styles.swipeHint}>{t('odontogram.swipeHint')}</p>

        {/* ONE unified SVG canvas containing all 32 teeth */}
        <div className={styles.svgWrapper}>
          <svg
            className={styles.odontogramSvg}
            viewBox="0 0 820 226"
            width="820"
            height="226"
            fill="none"
          >
            {/* Background Canvas Card */}
            <rect
              x="2"
              y="2"
              width="816"
              height="222"
              rx="10"
              fill="var(--color-surface)"
              stroke="var(--color-border-subtle)"
              strokeWidth="1"
            />

            {/* Sagittal Vertical Meridian Line (R • L) */}
            <line
              x1="410"
              y1="8"
              x2="410"
              y2="218"
              stroke="var(--color-border)"
              strokeWidth="1"
              strokeDasharray="3,3"
            />

            {/* Horizontal Okklyuzion Meridian Bar */}
            <rect
              x="14"
              y="94"
              width="792"
              height="28"
              rx="6"
              fill="var(--color-surface-container-low)"
              stroke="var(--color-border-subtle)"
              strokeWidth="1"
            />
            <circle cx="30" cy="108" r="3.5" fill="var(--color-cyan)" />
            <text
              x="42"
              y="112"
              fontFamily="var(--font-body)"
              fontSize="12"
              fontWeight="600"
              fill="var(--color-text-secondary)"
            >
              {t('odontogram.midline')}
            </text>
            <circle cx="410" cy="108" r="4.5" fill="var(--color-cyan)" />
            <text
              x="790"
              y="112"
              textAnchor="end"
              fontFamily="var(--font-body)"
              fontSize="12"
              fontWeight="600"
              fill="var(--color-text-muted)"
            >
              {t('odontogram.occlusalPlane')}
            </text>

            {/* Upper Row Teeth (18..11, 21..28) */}
            {UPPER_TEETH.map((tooth) => (
              <ToothSvgNode
                key={tooth.id}
                toothConfig={tooth}
                toothData={chartData[tooth.id]}
                isSelected={selectedToothId === tooth.id}
                isUpper={true}
                onSelect={handleSelect}
              />
            ))}

            {/* Lower Row Teeth (48..41, 31..38) */}
            {LOWER_TEETH.map((tooth) => (
              <ToothSvgNode
                key={tooth.id}
                toothConfig={tooth}
                toothData={chartData[tooth.id]}
                isSelected={selectedToothId === tooth.id}
                isUpper={false}
                onSelect={handleSelect}
              />
            ))}
          </svg>
        </div>

        {/* Lower Arch (Mandibula) Footer Row */}
        <div className={styles.archHeader}>
          <div className={styles.archHeaderGroup}>
            <span className={styles.archTitle}>{t('odontogram.lowerJaw')}</span>
            <span className={styles.quadrantBadge}>{t('odontogram.quadrant4')}</span>
          </div>
          <div className={styles.archHeaderGroup}>
            <span className={styles.quadrantBadge}>{t('odontogram.quadrant3')}</span>
            <span className={styles.fdiTag}>{t('odontogram.fdiStandard')}</span>
          </div>
        </div>

        {/* Legend Footer */}
        <div className={styles.legendRow}>
          <div className={styles.legendItem}>
            <span
              className={styles.legendIndicator}
              style={{ backgroundColor: 'var(--color-surface)', border: '1.5px solid var(--color-outline)' }}
            />
            <span>{t('odontogram.conditions.healthy')}</span>
          </div>
          <div className={styles.legendItem}>
            <span
              className={styles.legendIndicator}
              style={{ backgroundColor: 'var(--color-danger-bg)', border: '1.5px solid var(--color-danger)' }}
            />
            <span>{t('odontogram.conditions.caries')}</span>
          </div>
          <div className={styles.legendItem}>
            <span
              className={styles.legendIndicator}
              style={{ backgroundColor: 'var(--color-success-bg)', border: '1.5px solid var(--color-success)' }}
            />
            <span>{t('odontogram.conditions.treated')}</span>
          </div>
          <div className={styles.legendItem}>
            <span
              className={styles.legendIndicator}
              style={{ backgroundColor: 'var(--color-info-bg)', border: '1.5px solid #2563EB' }}
            />
            <span>{t('odontogram.conditions.crown')}</span>
          </div>
          <div className={styles.legendItem}>
            <span
              className={styles.legendIndicator}
              style={{
                backgroundColor: 'var(--color-surface-container-low)',
                border: '1.5px dashed var(--color-outline)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '10px',
                fontWeight: '800',
                color: 'var(--color-text-muted)',
                lineHeight: 1
              }}
            >
              ✕
            </span>
            <span>{t('odontogram.conditions.missing') || t('common.extracted')}</span>
          </div>
          <div className={styles.legendItem}>
            <span
              className={styles.legendIndicator}
              style={{ backgroundColor: 'rgba(6, 182, 212, 0.15)', border: '2px solid var(--color-cyan)' }}
            />
            <span style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>
              {t('odontogram.selectedTooth')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
