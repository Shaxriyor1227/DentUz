import React, { memo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './Odontogram.module.css';
import ToothGraphic, { ToothDefs } from '../Tooth/ToothGraphic';
import { getTooth, UPPER_TEETH, LOWER_TEETH } from '../Tooth/toothShapes';

const VIEW_WIDTH = 820;
const VIEW_HEIGHT = 404;
const MIDLINE_X = VIEW_WIDTH / 2;
const MIDLINE_GAP = 1.5;
const TOOTH_GAP = 3;

// Distances from the outer edge of an arch; the lower arch mirrors the upper one.
const GUM_LINE = 82;
const OCCLUSAL_CENTER = 154;
const NUMBER_CENTER = 189;
const ARCH_HEIGHT = 200;

/** Places the teeth of one arch side by side, outwards from the midline. */
function layoutArch(ids) {
  const place = (side, direction) => {
    let edge = MIDLINE_GAP;
    return side.map((id) => {
      const { width } = getTooth(id).shape;
      const x = MIDLINE_X + direction * (edge + width / 2);
      edge += width + TOOTH_GAP;
      return { id, x, width };
    });
  };
  // Right side is reversed back so that Tab moves left to right.
  return [...place(ids.slice(0, 8).reverse(), -1).reverse(), ...place(ids.slice(8), 1)];
}

const TEETH = [...layoutArch(UPPER_TEETH), ...layoutArch(LOWER_TEETH)];

// Memoized: selecting a tooth redraws only the teeth that changed.
const ToothNode = memo(function ToothNode({ id, x, width, status, statusLabel, isSelected, onSelect }) {
  const { isUpper } = getTooth(id);
  const atY = (distance) => (isUpper ? distance : VIEW_HEIGHT - distance);

  const handleKeyDown = (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onSelect(id);
  };

  return (
    <g
      className={`${styles.toothNode} ${isSelected ? styles.selected : ''}`}
      role="button"
      tabIndex={0}
      aria-pressed={isSelected}
      aria-label={`${id}, ${statusLabel}`}
      onClick={() => onSelect(id)}
      onKeyDown={handleKeyDown}
    >
      <title>{`${id} • ${statusLabel}`}</title>
      <rect
        className={styles.toothCell}
        x={x - width / 2 - 1}
        y={isUpper ? 4 : VIEW_HEIGHT - ARCH_HEIGHT}
        width={width + 2}
        height={ARCH_HEIGHT - 4}
        rx={8}
      />
      <g transform={`translate(${x} ${atY(GUM_LINE)})`}>
        <ToothGraphic id={id} status={status} withGum />
      </g>
      <g transform={`translate(${x} ${atY(OCCLUSAL_CENTER)})`}>
        <ToothGraphic id={id} status={status} view="occlusal" />
      </g>
      <text className={styles.toothNumber} data-status={status} x={x} y={atY(NUMBER_CENTER) + 4.5} textAnchor="middle">
        {id}
      </text>
    </g>
  );
});

export default function Odontogram({
  chartData = {},
  selectedToothId = '16',
  onSelectTooth,
  onUpdateStatus,
  hideHeader = false
}) {
  const { t } = useTranslation();
  const handleSelect = useCallback((toothId) => onSelectTooth?.(toothId), [onSelectTooth]);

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

        <div className={styles.svgWrapper}>
          <svg className={styles.odontogramSvg} viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`} fill="none">
            <ToothDefs />
            <line className={styles.axis} x1={MIDLINE_X} y1="6" x2={MIDLINE_X} y2={VIEW_HEIGHT - 6} />
            <line className={styles.axis} x1="10" y1={VIEW_HEIGHT / 2} x2={VIEW_WIDTH - 10} y2={VIEW_HEIGHT / 2} />

            {TEETH.map(({ id, x, width }) => {
              const status = chartData[id]?.status || 'healthy';
              return (
                <ToothNode
                  key={id}
                  id={id}
                  x={x}
                  width={width}
                  status={status}
                  statusLabel={t(`odontogram.conditions.${status}`)}
                  isSelected={String(selectedToothId) === id}
                  onSelect={handleSelect}
                />
              );
            })}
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
