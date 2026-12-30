import { describe, expect, it } from 'vitest'
import {
  CUSTOM_AREA_VALUE,
  areaSelectionFor,
  customAreaOptions,
  exactAddressLabel,
  publicAreaLabel,
  resolveAreaSelection,
  validateCustomAddress,
} from './custom-address'

const custom = {
  city: ' Hawassa ',
  subCity: 'Tabor',
  kebele: '03',
  landmark: 'Near the main gate',
}

describe('custom address', () => {
  it('public label shows sub-city and city only', () => {
    expect(publicAreaLabel(custom)).toBe('Tabor, Hawassa')
    expect(publicAreaLabel(custom)).not.toContain('Kebele')
    expect(publicAreaLabel(custom)).not.toContain('main gate')
  })

  it('exact label includes kebele and landmark', () => {
    expect(exactAddressLabel(custom)).toBe(
      'Near the main gate, Kebele 03, Tabor, Hawassa'
    )
  })

  it('requires city and sub-city', () => {
    expect(validateCustomAddress(custom)).toBeNull()
    expect(
      validateCustomAddress({
        city: '',
        subCity: 'Tabor',
        kebele: '',
        landmark: '',
      })
    ).toBe('address.required')
    expect(
      validateCustomAddress({
        city: 'Hawassa',
        subCity: ' ',
        kebele: '',
        landmark: '',
      })
    ).toBe('address.required')
  })

  it('resolves preset and custom selections', () => {
    expect(resolveAreaSelection('Bole, Addis Ababa', custom)).toEqual({
      area: 'Bole, Addis Ababa',
      customAddress: null,
    })
    const resolved = resolveAreaSelection(CUSTOM_AREA_VALUE, custom)
    expect(resolved.area).toBe('Tabor, Hawassa')
    expect(resolved.customAddress?.city).toBe('Hawassa')
  })

  it('reopens the picker on Other for a stored custom area', () => {
    expect(areaSelectionFor('Bole, Addis Ababa').selection).toBe(
      'Bole, Addis Ababa'
    )
    const reopened = areaSelectionFor('Tabor, Hawassa')
    expect(reopened.selection).toBe(CUSTOM_AREA_VALUE)
    expect(reopened.custom.subCity).toBe('Tabor')
    expect(reopened.custom.city).toBe('Hawassa')
  })

  it('filter options include custom areas present, not presets', () => {
    expect(
      customAreaOptions(['Bole, Addis Ababa', 'Tabor, Hawassa', '', null])
    ).toEqual(['Tabor, Hawassa'])
  })
})
