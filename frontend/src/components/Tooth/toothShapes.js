// Tooth outlines built from real proportions (about 6 units per mm of crown width).
//
// Every tooth is drawn once, as an upper right one: the origin sits on the gum line,
// the crown grows towards +y, the roots towards -y and the midline is on the +x side.
// ToothGraphic mirrors that drawing for the other three quadrants.

const UPPER = {
  1: { kind: 'incisor', width: 48, crown: 44, root: 56, depth: 27 },
  2: { kind: 'incisor', width: 38, crown: 40, root: 55, depth: 25 },
  3: { kind: 'canine', width: 43, crown: 44, root: 66, depth: 32 },
  4: { kind: 'premolar', width: 41, crown: 37, root: 54, depth: 38, split: true },
  5: { kind: 'premolar', width: 41, crown: 36, root: 55, depth: 38 },
  6: { kind: 'molar', width: 60, crown: 34, root: 54, depth: 42, cusps: 2, palatalRoot: true },
  7: { kind: 'molar', width: 56, crown: 33, root: 51, depth: 41, cusps: 2, palatalRoot: true },
  8: { kind: 'molar', width: 50, crown: 30, root: 42, depth: 38, cusps: 2, narrowRoots: true }
};

const LOWER = {
  1: { kind: 'incisor', width: 33, crown: 37, root: 50, depth: 24 },
  2: { kind: 'incisor', width: 36, crown: 38, root: 54, depth: 25 },
  3: { kind: 'canine', width: 41, crown: 44, root: 62, depth: 31 },
  4: { kind: 'premolar', width: 42, crown: 37, root: 55, depth: 34 },
  5: { kind: 'premolar', width: 43, crown: 35, root: 56, depth: 36 },
  6: { kind: 'molar', width: 63, crown: 33, root: 54, depth: 40, cusps: 3 },
  7: { kind: 'molar', width: 60, crown: 32, root: 50, depth: 39, cusps: 2 },
  8: { kind: 'molar', width: 56, crown: 30, root: 42, depth: 37, cusps: 2, narrowRoots: true }
};

const NECK_RATIO = { incisor: 0.68, canine: 0.7, premolar: 0.72, molar: 0.8 };

function crownPath({ kind, width, crown: h, cusps = 1 }) {
  const c = width / 2;
  const n = c * NECK_RATIO[kind];
  const neck = `Q0,-7 ${-n},0 Z`;

  if (kind === 'incisor') {
    return `M${-n},0 C${-n * 1.15},${h * 0.25} ${-c},${h * 0.5} ${-c},${h * 0.76}
      Q${-c},${h * 0.97} ${-c * 0.6},${h * 0.98} L${c * 0.76},${h} Q${c},${h} ${c},${h * 0.8}
      C${c},${h * 0.5} ${n * 1.15},${h * 0.25} ${n},0 ${neck}`;
  }

  const shoulder = kind === 'canine' ? 0.58 : 0.66;
  const start = `M${-n},0 C${-c * 0.95},${h * 0.18} ${-c},${h * 0.38} ${-c},${h * shoulder}`;
  const end = `C${c},${h * 0.38} ${c * 0.95},${h * 0.18} ${n},0 ${neck}`;

  if (kind !== 'molar') {
    const tip = c * 0.06;
    return `${start} C${-c},${h * 0.8} ${-c * 0.5},${h * 0.88} ${tip - 5},${h * 0.98}
      Q${tip},${h * 1.03} ${tip + 5},${h * 0.98}
      C${c * 0.55},${h * 0.88} ${c},${h * 0.8} ${c},${h * shoulder} ${end}`;
  }

  // One rounded bump per cusp, joined at the grooves; the outer ends rise into the sides.
  const step = (2 * c) / cusps;
  const bumps = Array.from({ length: cusps }, (_, i) => {
    const from = -c + i * step;
    const to = from + step;
    const endY = i === cusps - 1 ? shoulder : 0.86;
    return `C${from + step * 0.12},${h * 1.06} ${to - step * 0.12},${h * 1.06} ${to},${h * endY}`;
  }).join(' ');
  return `${start} ${bumps} ${end}`;
}

function singleRoot(from, to, apex, length) {
  const tip = 3;
  return `M${from},3 C${from * 0.96},${-length * 0.38} ${apex - tip * 2.2},${-length * 0.75} ${apex - tip},${-length * 0.95}
    Q${apex},${-length * 1.04} ${apex + tip},${-length * 0.95}
    C${apex + tip * 2.2},${-length * 0.75} ${to * 0.96},${-length * 0.38} ${to},3 Z`;
}

function forkedRoot(neck, spread, length, trunk) {
  const distal = -spread - 2;
  const mesial = spread - 1;
  return `M${-neck},3 C${-neck * 1.02},${-length * 0.35} ${distal - 7},${-length * 0.7} ${distal - 3},${-length * 0.95}
    Q${distal},${-length * 1.04} ${distal + 3},${-length * 0.94}
    C${distal + 8},${-length * 0.65} -4,${-trunk - 9} 0,${-trunk}
    C4,${-trunk - 9} ${mesial - 8},${-length * 0.65} ${mesial - 3},${-length * 0.94}
    Q${mesial},${-length * 1.04} ${mesial + 3},${-length * 0.95}
    C${mesial + 7},${-length * 0.7} ${neck * 1.02},${-length * 0.35} ${neck},3 Z`;
}

/** Gum around one tooth: it dips over the neck and fills the gap next to it. */
function gumPath({ kind, width, crown }) {
  const half = width / 2 + 1.5;
  const n = (width / 2) * NECK_RATIO[kind];
  const papilla = crown * 0.34;
  return `M${-half},-48 L${half},-48 L${half},${papilla} Q${n * 1.12},${papilla * 0.55} ${n * 0.96},-1
    Q0,-9 ${-n * 0.96},-1 Q${-n * 1.12},${papilla * 0.55} ${-half},${papilla} Z`;
}

/** Soft vertical hollows between the lobes of the crown. */
function reliefPaths({ kind, width, crown: h, cusps }) {
  const c = width / 2;
  if (kind === 'incisor') {
    return [-0.3, 0.32].map((at) => `M${c * at * 0.8},${h * 0.4} Q${c * at},${h * 0.65} ${c * at * 1.1},${h * 0.92}`);
  }
  if (kind !== 'molar') {
    return [-0.52, 0.56].map((at) => `M${c * at * 0.85},${h * 0.3} Q${c * at},${h * 0.5} ${c * at * 0.9},${h * 0.76}`);
  }
  const step = width / cusps;
  return Array.from({ length: cusps - 1 }, (_, i) => {
    const x = -c + step * (i + 1);
    return `M${x},${h * 0.84} Q${x + 1.5},${h * 0.62} ${x},${h * 0.4}`;
  });
}

const canal = (from, to, crown, length) =>
  `M${from * 0.5},${crown * 0.4} C${from},0 ${to},${-length * 0.4} ${to},${-length * 0.86}`;

function rootParts({ kind, width, crown, root, split, palatalRoot, narrowRoots }) {
  const neck = (width / 2) * NECK_RATIO[kind];

  if (kind === 'molar') {
    const spread = neck * (narrowRoots ? 0.36 : 0.66);
    return {
      back: palatalRoot ? singleRoot(-neck * 0.5, neck * 0.5, 0, root * 1.02) : null,
      front: forkedRoot(neck, spread, root, root * 0.36),
      canals: [canal(-neck * 0.5, -spread - 2, crown, root), canal(neck * 0.5, spread - 1, crown, root)]
    };
  }
  if (split) {
    return {
      back: null,
      front: forkedRoot(neck, neck * 0.42, root, root * 0.55),
      canals: [canal(-3, -neck * 0.42 - 2, crown, root), canal(3, neck * 0.42 - 1, crown, root)]
    };
  }
  return { back: null, front: singleRoot(-neck, neck, -2, root), canals: [canal(0, -2, crown, root)] };
}

function occlusalParts({ kind, width, depth: d, cusps }, isUpper) {
  const c = width / 2;

  if (kind === 'incisor' || kind === 'canine') {
    const front = kind === 'canine' ? 0.6 : 0.5;
    return {
      outline: `M${-c},${-d * 0.1} C${-c * 0.94},${-d * 0.46} ${-c * 0.45},${-d * front} 0,${-d * front}
        C${c * 0.45},${-d * front} ${c * 0.94},${-d * 0.46} ${c},${-d * 0.1}
        C${c * 0.92},${d * 0.22} ${c * 0.5},${d * 0.5} 0,${d * 0.5}
        C${-c * 0.5},${d * 0.5} ${-c * 0.92},${d * 0.22} ${-c},${-d * 0.1} Z`,
      cusps: [[0, -d * 0.28, c * 0.6, d * 0.16]],
      grooves: [
        `M${-c * 0.76},${-d * 0.1} Q0,${-d * (front - 0.18)} ${c * 0.76},${-d * 0.1}`,
        `M${-c * 0.42},${d * 0.12} Q0,${d * 0.36} ${c * 0.42},${d * 0.12}`
      ]
    };
  }

  const r = d / 2;
  if (kind === 'premolar') {
    return {
      outline: `M${-c},${-r * 0.1} C${-c},${-r * 0.8} ${-c * 0.6},${-r} 0,${-r} C${c * 0.6},${-r} ${c},${-r * 0.8} ${c},${-r * 0.1}
        C${c},${r * 0.65} ${c * 0.55},${r} 0,${r} C${-c * 0.55},${r} ${-c},${r * 0.65} ${-c},${-r * 0.1} Z`,
      cusps: [[0, -r * 0.42, c * 0.52, r * 0.36], [0, r * 0.56, c * 0.42, r * 0.28]],
      grooves: [
        `M${-c * 0.5},${r * 0.05} Q0,${r * 0.28} ${c * 0.5},${r * 0.05}`,
        `M${-c * 0.68},${-r * 0.28} L${-c * 0.5},${r * 0.05} L${-c * 0.64},${r * 0.38}`,
        `M${c * 0.68},${-r * 0.28} L${c * 0.5},${r * 0.05} L${c * 0.64},${r * 0.38}`
      ]
    };
  }

  // Upper molars lean into a rhombus, lower ones are closer to a rectangle.
  const lean = isUpper ? c * 0.1 : 0;
  const outline = `M${-c},0 C${-c + lean},${-r * 0.75} ${-c * 0.8 + lean},${-r} ${-c * 0.35 + lean},${-r}
    Q${lean},${-r * 0.9} ${c * 0.35 + lean},${-r} C${c * 0.8 + lean},${-r} ${c + lean * 0.4},${-r * 0.75} ${c},0
    C${c - lean},${r * 0.75} ${c * 0.8 - lean},${r} ${c * 0.35 - lean},${r}
    Q${-lean},${r * 0.9} ${-c * 0.35 - lean},${r} C${-c * 0.8 - lean},${r} ${-c - lean * 0.4},${r * 0.75} ${-c},0 Z`;

  const grooves = isUpper
    ? [
        `M${c * 0.62},${-r * 0.12} Q${c * 0.3},${r * 0.12} ${c * 0.08},${-r * 0.02} L${c * 0.06},${-r * 0.72}`,
        `M${c * 0.08},${-r * 0.02} L${-c * 0.28},${r * 0.2}`,
        `M${-c * 0.62},${-r * 0.06} Q${-c * 0.42},${r * 0.1} ${-c * 0.28},${r * 0.2} L${-c * 0.24},${r * 0.76}`
      ]
    : [
        `M${-c * 0.66},0 Q${-c * 0.3},${r * 0.16} 0,0 T${c * 0.66},0`,
        `M${cusps === 3 ? c * 0.24 : 0},${-r * 0.74} L0,0 L0,${r * 0.74}`,
        ...(cusps === 3 ? [`M${-c * 0.36},${r * 0.06} L${-c * 0.46},${-r * 0.7}`] : [])
      ];
  const cuspCenters = [-0.48, 0.46].flatMap((x) => [-0.46, 0.5].map((y) => [c * x, r * y, c * 0.32, r * 0.32]));
  return { outline, grooves, cusps: cuspCenters };
}

const buildArch = (specs, isUpper) =>
  Object.fromEntries(
    Object.entries(specs).map(([position, spec]) => [
      position,
      {
        ...spec,
        crownPath: crownPath(spec),
        gum: gumPath(spec),
        relief: reliefPaths(spec),
        roots: rootParts(spec),
        occlusal: occlusalParts(spec, isUpper)
      }
    ])
  );

const SHAPES = { upper: buildArch(UPPER, true), lower: buildArch(LOWER, false) };

/** Shape and orientation of a tooth by its FDI number, e.g. '16'. */
export function getTooth(id) {
  const [quadrant, position] = String(id);
  const isUpper = quadrant === '1' || quadrant === '2';
  const isRight = quadrant === '1' || quadrant === '4';
  return { shape: SHAPES[isUpper ? 'upper' : 'lower'][position], isUpper, isRight };
}

export const UPPER_TEETH = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28].map(String);
export const LOWER_TEETH = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38].map(String);
