import { describe, expect, it } from 'vitest'
import { LANG_CODES, loadDict, translate } from './i18n'
import { am } from '@/locales/am'
import { ar } from '@/locales/ar'
import { en } from '@/locales/en'
import { es } from '@/locales/es'
import { fr } from '@/locales/fr'
import { om } from '@/locales/om'

const DICTS = { en, am, om, fr, es, ar }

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

  it('phase-4 strings exist in every locale', () => {
    const phase4Keys = Object.keys(DICTS.en).filter((key) =>
      key.startsWith('phase4.')
    )
    expect(phase4Keys.length).toBeGreaterThan(50)
    for (const lang of LANG_CODES) {
      for (const key of phase4Keys) {
        expect(DICTS[lang][key]?.trim().length).toBeGreaterThan(0)
      }
    }
  })

  it('lazy locale loading falls back to English until loaded', async () => {
    expect(translate('fr', 'phase4.send_request')).not.toBe(
      'phase4.send_request'
    )
    const dict = await loadDict('fr')
    expect(dict['phase4.send_request']).toBe(fr['phase4.send_request'])
    expect(translate('fr', 'phase4.send_request')).toBe(
      fr['phase4.send_request']
    )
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
