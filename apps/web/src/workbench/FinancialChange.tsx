import { money } from './types'

export function changeTone(value: number | null | undefined) {
  return value == null || value === 0 ? 'flat' : value > 0 ? 'gain' : 'loss'
}

export function signedMoney(value: number | null | undefined, digits = 2) {
  if (value == null) return '—'
  return (value > 0 ? '+' : value < 0 ? '−' : '') + '¥' + money(Math.abs(value), digits)
}

export function FinancialChange({ value, digits = 2, spaced = false }: { value: number | null | undefined; digits?: number; spaced?: boolean }) {
  if (spaced && value != null) return <span className={'financial-change spaced ' + changeTone(value)}>
    <span>{value > 0 ? '+' : value < 0 ? '−' : ''}¥</span><span>{money(Math.abs(value), digits)}</span></span>
  return <span className={'financial-change ' + changeTone(value)}>{signedMoney(value, digits)}</span>
}
