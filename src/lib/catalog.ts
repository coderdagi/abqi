/**
 * Shared catalogue constants (subjects / areas).
 *
 * Extracted from `src/lib/db.ts` (Phase 4) so public discovery and other
 * real-data screens do not pull the 1,200-line demo seed database into
 * their bundle chunk just to render two filter lists. `db.ts` re-exports
 * these for the remaining demo screens.
 */
export const subjects = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'English',
  'Psychology',
  'Guitar',
  'Vocal & singing',
  'Music theory',
  'Coding',
  'Language conversation',
  'Homework help',
] as const

export const areas = [
  'Bole, Addis Ababa',
  'Kazanchis, Addis Ababa',
  'Piassa, Addis Ababa',
  'Sarbet, Addis Ababa',
  'Megenagna, Addis Ababa',
  'Gerji, Addis Ababa',
  'Summit, Addis Ababa',
  'Kality, Addis Ababa',
  'Approved area · online first',
] as const

/** Grade/level bands used by the level search filter (matched against the
 * free-text `grades` field teachers write, e.g. "Grades 5–8"). */
export const levelBands = [
  { id: 'primary', label: 'Primary (Grades 1–6)', grades: [1, 2, 3, 4, 5, 6] },
  { id: 'middle', label: 'Middle (Grades 7–8)', grades: [7, 8] },
  { id: 'secondary', label: 'Secondary (Grades 9–12)', grades: [9, 10, 11, 12] },
  { id: 'adult', label: 'Adult / trainee', grades: [] as number[] },
] as const

export type LevelBandId = (typeof levelBands)[number]['id']
