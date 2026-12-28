// Presentation only: simulation, turns, scoring and anchor placement are identical.
export const CRASHOUT_PRESENTATIONS = Object.freeze([
  Object.freeze({ id: 'voxel', label: 'Classic · Voxel', description: 'The original stylized city and cars.' }),
  Object.freeze({ id: 'realistic', label: 'Realistic · Cinematic', description: 'Detailed metal, glass, streets, wrecks and spatial crash audio.' }),
]);
export const DEFAULT_CRASHOUT_PRESENTATION = CRASHOUT_PRESENTATIONS[0].id;
export function normalizeCrashoutPresentation(value) {
  return CRASHOUT_PRESENTATIONS.some(p => p.id === value) ? value : DEFAULT_CRASHOUT_PRESENTATION;
}
