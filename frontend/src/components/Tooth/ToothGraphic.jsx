import React from 'react';
import styles from './ToothGraphic.module.css';
import { getTooth } from './toothShapes';

/** Gradients shared by every tooth on the page. Render once, inside any visible svg. */
export function ToothDefs() {
  return (
    <defs>
      <linearGradient id="tooth-enamel" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" className={styles.enamelNeck} />
        <stop offset="0.45" className={styles.enamelBody} />
        <stop offset="1" className={styles.enamelEdge} />
      </linearGradient>
      <linearGradient id="tooth-root" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" className={styles.rootSide} />
        <stop offset="0.45" className={styles.rootLight} />
        <stop offset="1" className={styles.rootSide} />
      </linearGradient>
      {/* Overlays: they darken the edges, so any base color reads as a rounded body. */}
      <linearGradient id="tooth-shade" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#8A6326" stopOpacity="0.3" />
        <stop offset="0.2" stopColor="#8A6326" stopOpacity="0.06" />
        <stop offset="0.5" stopColor="#8A6326" stopOpacity="0" />
        <stop offset="0.8" stopColor="#8A6326" stopOpacity="0.07" />
        <stop offset="1" stopColor="#8A6326" stopOpacity="0.34" />
      </linearGradient>
      <linearGradient id="tooth-neck" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#8A5A1E" stopOpacity="0.4" />
        <stop offset="0.3" stopColor="#8A5A1E" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="tooth-incisal" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0.68" stopColor="#8FA9BC" stopOpacity="0" />
        <stop offset="1" stopColor="#8FA9BC" stopOpacity="0.32" />
      </linearGradient>
      <radialGradient id="tooth-rim">
        <stop offset="0.55" stopColor="#8A6326" stopOpacity="0" />
        <stop offset="1" stopColor="#8A6326" stopOpacity="0.36" />
      </radialGradient>
      <radialGradient id="tooth-shine">
        <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.95" />
        <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="tooth-decay">
        <stop offset="0" stopColor="#1F0F08" />
        <stop offset="0.6" stopColor="#4A2412" />
        <stop offset="1" stopColor="#8A4B22" />
      </radialGradient>
      <linearGradient id="tooth-gum" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" className={styles.gum} stopOpacity="0" />
        <stop offset="0.45" className={styles.gum} stopOpacity="0.45" />
        <stop offset="0.85" className={styles.gum} stopOpacity="0.92" />
        <stop offset="1" className={styles.gum} stopOpacity="1" />
      </linearGradient>
      <linearGradient id="tooth-metal" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#7C8A9C" />
        <stop offset="0.4" stopColor="#E2E8F0" />
        <stop offset="1" stopColor="#7C8A9C" />
      </linearGradient>
    </defs>
  );
}

const THREADS = [0.24, 0.38, 0.52, 0.66, 0.8];

function ImplantScrew({ length }) {
  return (
    <>
      <path
        className={styles.screw}
        d={`M-6,3 L-6,-7 L-9,-9 L-7,${-length * 0.84} Q0,${-length * 1.04} 7,${-length * 0.84} L9,-9 L6,-7 L6,3 Z`}
      />
      {THREADS.map((at) => (
        <path key={at} className={styles.thread} d={`M-9.5,${-length * at + 2} L9.5,${-length * at - 2}`} />
      ))}
    </>
  );
}

function FacialView({ shape, status, withGum }) {
  const { crownPath, gum, relief, roots, crown: h, root, width, kind } = shape;

  if (status === 'missing') {
    const arm = Math.min(width * 0.3, 13);
    return (
      <>
        {withGum && <path className={styles.gumTissue} d={gum} />}
        <path className={styles.ghost} d={roots.front} />
        <path className={styles.ghost} d={crownPath} />
        <path
          className={styles.cross}
          d={`M${-arm},${h / 2 - arm} L${arm},${h / 2 + arm} M${arm},${h / 2 - arm} L${-arm},${h / 2 + arm}`}
        />
      </>
    );
  }

  return (
    <>
      {status === 'implant' ? (
        <ImplantScrew length={root} />
      ) : (
        <>
          {roots.back && <path className={`${styles.root} ${styles.rootBack}`} d={roots.back} />}
          <path className={styles.root} d={roots.front} />
          <path className={styles.shade} d={roots.front} />
        </>
      )}
      {withGum && <path className={styles.gumTissue} d={gum} />}
      <path className={styles.enamel} d={crownPath} />
      <path className={styles.neck} d={crownPath} />
      <path className={styles.shade} d={crownPath} />
      {kind === 'incisor' && <path className={styles.incisal} d={crownPath} />}
      {relief.map((d) => <path key={d} className={styles.hollow} d={d} />)}
      {kind === 'molar' && relief.map((d) => <path key={d} className={styles.groove} d={d} />)}
      <ellipse className={styles.shine} cx={width * 0.1} cy={h * 0.42} rx={width * 0.17} ry={h * 0.3} />
      {status === 'rootCanal' && roots.canals.map((d) => <path key={d} className={styles.canal} d={d} />)}
      {status === 'caries' && (
        <path
          className={styles.lesion}
          transform={`translate(${-width * 0.1} ${h * 0.6})`}
          d="M-7,-1 C-8,-6 -2,-8 2,-6 C7,-7 9,-1 7,3 C5,8 -1,6 -3,6 C-7,6 -7,2 -7,-1 Z"
        />
      )}
      {status === 'treated' && (
        <path
          className={styles.filling}
          transform={`translate(${-width * 0.06} ${h * 0.58})`}
          d="M-9,-3 Q-8,-8 -2,-7 Q8,-9 9,-2 Q10,6 3,7 Q-8,9 -9,-3 Z"
        />
      )}
    </>
  );
}

function OcclusalView({ shape, status }) {
  const { outline, grooves, cusps } = shape.occlusal;

  if (status === 'missing') return <path className={styles.ghost} d={outline} />;

  return (
    <>
      <path className={styles.enamel} d={outline} />
      <path className={styles.rim} d={outline} />
      {cusps.map(([cx, cy, rx, ry]) => (
        <ellipse key={`${cx},${cy}`} className={styles.shine} cx={cx} cy={cy} rx={rx} ry={ry} />
      ))}
      {status === 'treated' ? (
        <path className={styles.filling} d={outline} transform="scale(0.5)" />
      ) : (
        <>
          {grooves.map((d) => <path key={d} className={styles.hollow} d={d} />)}
          {grooves.map((d) => <path key={d} className={styles.groove} d={d} />)}
        </>
      )}
      {status === 'caries' && (
        <path className={styles.lesion} d="M-9,0 C-10,-5 -4,-6 0,-4 C4,-7 10,-4 9,1 C8,5 3,4 0,5 C-4,7 -8,5 -9,0 Z" />
      )}
      {status === 'implant' && <circle className={styles.screw} r="4.5" />}
      {status === 'rootCanal' && <circle className={styles.access} r="4.5" />}
    </>
  );
}

/**
 * One tooth as an svg group. The origin is the gum line for the 'facial' view
 * and the centre of the biting surface for the 'occlusal' one.
 * withGum adds the gum, which only joins up when teeth stand side by side.
 */
export default function ToothGraphic({ id, status = 'healthy', view = 'facial', withGum = false }) {
  const { shape, isUpper, isRight } = getTooth(id);
  const View = view === 'occlusal' ? OcclusalView : FacialView;
  return (
    <g className={styles[status]} transform={`scale(${isRight ? 1 : -1} ${isUpper ? 1 : -1})`}>
      <View shape={shape} status={status} withGum={withGum} />
    </g>
  );
}
