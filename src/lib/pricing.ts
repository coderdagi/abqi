export type PriceType = 'hour' | 'lesson' | 'week' | 'month' | 'course'

export const priceTypes: { value: PriceType; label: string; short: string; unit: string }[] = [
  { value: 'hour', label: 'Per hour', short: '/hour', unit: 'hour' },
  { value: 'lesson', label: 'Per lesson / session', short: '/lesson', unit: 'lesson' },
  { value: 'week', label: 'Per week', short: '/week', unit: 'week' },
  { value: 'month', label: 'Per month', short: '/month', unit: 'month' },
  { value: 'course', label: 'Per course / package', short: '/course', unit: 'course' },
]

export function normalizePriceType(value: unknown): PriceType {
  return priceTypes.some((p) => p.value === value) ? (value as PriceType) : 'lesson'
}
export function priceTypeLabel(type: PriceType) {
  return priceTypes.find((p) => p.value === type)?.label ?? 'Per lesson / session'
}
export function priceUnit(type: PriceType, quantity = 1) {
  const unit = priceTypes.find((p) => p.value === type)?.unit ?? 'lesson'
  return quantity === 1 ? unit : `${unit}s`
}
export function formatPrice(priceEtb: number, type: PriceType) {
  if (!priceEtb || priceEtb <= 0) return 'Price not set'
  const short = priceTypes.find((p) => p.value === type)?.short ?? '/lesson'
  return `ETB ${priceEtb.toLocaleString()} ${short}`
}
export function formatBookingTotal(total: number, unitPrice: number, type: PriceType, quantity: number) {
  if (quantity === 1) return formatPrice(total, type)
  return `ETB ${total.toLocaleString()} total (${quantity} ${priceUnit(type, quantity)} × ETB ${unitPrice.toLocaleString()})`
}
export function quantityStep(type: PriceType) { return type === 'hour' ? 0.5 : 1 }
export function quantityMax(type: PriceType) {
  return type === 'hour' ? 100 : type === 'lesson' ? 100 : type === 'week' ? 52 : type === 'month' ? 24 : 10
}
