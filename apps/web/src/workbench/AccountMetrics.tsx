import { money } from './types'

export function AccountFlows({ inflow, outflow }: { inflow: number | null; outflow: number | null }) {
  return <div className="account-daily">
    <div><span>本月净流入</span><strong className={inflow ? 'gain' : 'flat'}>
      {inflow == null ? '—' : '¥' + money(inflow)}</strong></div>
    <div><span>本月净流出</span><strong className={outflow ? 'loss' : 'flat'}>
      {outflow == null ? '—' : '¥' + money(outflow)}</strong></div>
  </div>
}
