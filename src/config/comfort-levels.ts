/**
 * Comfort levels (spec §16): body text size presets.
 * junior = 18 px, standard = 16 px, comfort = 19 px.
 *
 * Applied as a `comfort-*` class on <html>; the CSS that scales the
 * `--text-*` tokens lives in src/styles/index.css.
 */
export const comfortLevels = ['junior', 'standard', 'comfort'] as const

export type ComfortLevel = (typeof comfortLevels)[number]

export const comfortLabels: Record<ComfortLevel, string> = {
  junior: 'Junior',
  standard: 'Standard',
  comfort: 'Comfort',
}

export const comfortSizes: Record<ComfortLevel, string> = {
  junior: '18 px body text',
  standard: '16 px body text',
  comfort: '19 px body text',
}

export const comfortDescriptions: Record<ComfortLevel, string> = {
  junior: 'Largest text — best for young learners and reading ease.',
  standard: 'Default text size for most people.',
  comfort: 'Slightly larger text with a little more breathing room.',
}
