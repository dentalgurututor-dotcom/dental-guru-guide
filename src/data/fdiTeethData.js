// Adult Permanent Dentition — FDI Two-Digit Notation Quick Reference (11–48)
// Pure structured data for Lab Rx tooth picking and student clinical review.

const QUAD_NAMES = {
  1: 'Upper Right (Q1)',
  2: 'Upper Left (Q2)',
  3: 'Lower Left (Q3)',
  4: 'Lower Right (Q4)',
};

const TOOTH_SPECS = {
  1: { short: 'CI', name: 'Central Incisor', type: 'Anterior', roots: '1 root', canals: '1 canal' },
  2: { short: 'LI', name: 'Lateral Incisor', type: 'Anterior', roots: '1 root', canals: '1 canal' },
  3: { short: 'C', name: 'Canine', type: 'Anterior', roots: '1 root (longest)', canals: '1 canal' },
  4: { short: 'P1', name: 'First Premolar', type: 'Premolar', upper: { roots: 'Usually 2 roots (B, P)', canals: '2 canals common' }, lower: { roots: '1 root', canals: '1 canal (occasionally 2)' } },
  5: { short: 'P2', name: 'Second Premolar', type: 'Premolar', upper: { roots: '1 root common', canals: '1–2 canals' }, lower: { roots: '1 root', canals: '1 canal common' } },
  6: { short: 'M1', name: 'First Molar', type: 'Molar', upper: { roots: '3 roots (MB, DB, P)', canals: '3–4 canals (MB2 common)' }, lower: { roots: '2 roots (M, D)', canals: '3–4 canals (MB, ML, D/DB, DL)' } },
  7: { short: 'M2', name: 'Second Molar', type: 'Molar', upper: { roots: '3 roots', canals: '3–4 canals' }, lower: { roots: '2 roots', canals: '3 canals common' } },
  8: { short: 'M3', name: 'Third Molar', type: 'Molar', upper: { roots: 'Variable (often fused)', canals: 'Variable anatomy' }, lower: { roots: 'Variable (2 common)', canals: 'Variable anatomy' } },
};

function makeTooth(quad, pos) {
  const fdi = `${quad}${pos}`;
  const isUpper = quad === 1 || quad === 2;
  const spec = TOOTH_SPECS[pos];
  const archSpec = spec.upper ? (isUpper ? spec.upper : spec.lower) : spec;
  return {
    fdi,
    quad,
    pos,
    arch: isUpper ? 'Maxillary (Upper)' : 'Mandibular (Lower)',
    quadName: QUAD_NAMES[quad],
    short: spec.short,
    name: `${isUpper ? 'Maxillary' : 'Mandibular'} ${spec.name}`,
    type: spec.type,
    roots: archSpec.roots,
    canals: archSpec.canals,
  };
}

export const UPPER_ROW = [
  ...[8, 7, 6, 5, 4, 3, 2, 1].map((p) => makeTooth(1, p)),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((p) => makeTooth(2, p)),
];

export const LOWER_ROW = [
  ...[8, 7, 6, 5, 4, 3, 2, 1].map((p) => makeTooth(4, p)),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((p) => makeTooth(3, p)),
];

export const ALL_TEETH_BY_FDI = Object.fromEntries(
  [...UPPER_ROW, ...LOWER_ROW].map((t) => [t.fdi, t])
);
