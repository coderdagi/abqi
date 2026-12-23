import { describe, expect, it } from 'vitest'
import { DICTS, LANG_CODES, translate } from './i18n'

describe('locale dictionaries', () => {
  it('all six locales carry exactly the English key set, with no blanks', () => {
    const englishKeys = Object.keys(DICTS.en).sort()
    expect(LANG_CODES).toHaveLength(6)
    for (const lang of LANG_CODES) {
      expect(Object.keys(DICTS[lang]).sort()).toEqual(englishKeys)
      for (const key of englishKeys) {
        expect(DICTS[lang][key]?.trim().length).toBeGreaterThan(0)
      }
    }
  })

  it('phase-3 strings exist in every locale', () => {
    const phase3Keys = Object.keys(DICTS.en).filter((key) =>
      key.startsWith('phase3.')
    )
    expect(phase3Keys.length).toBeGreaterThan(15)
    for (const lang of LANG_CODES) {
      for (const key of phase3Keys) {
        expect(translate(lang, key)).not.toBe(key)
      }
    }
  })

  it('trust-loop strings exist in every locale', () => {
    const trustKeys = Object.keys(DICTS.en).filter((key) =>
      key.startsWith('trust.')
    )
    expect(trustKeys.length).toBeGreaterThan(10)
    for (const lang of LANG_CODES) {
      for (const key of trustKeys) {
        expect(translate(lang, key)).not.toBe(key)
      }
    }
  })
})
