import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { ChevronDown, CreditCard, LayoutDashboard } from 'lucide-react'
import { accountKeys } from './account-series'
import type { AccountProfiles } from './types'

export function OverviewNavigation({ profiles, pathname, onNavigate }: {
  profiles: AccountProfiles; pathname: string; onNavigate: () => void
}) {
  const [expanded, setExpanded] = useState(true)
  useEffect(() => { if (pathname.startsWith('/accounts/')) setExpanded(true) }, [pathname])
  return <div className="overview-nav">
    <div className="overview-nav-row">
      <NavLink to="/" end onClick={() => { setExpanded(true); onNavigate() }} className={({ isActive }) => 'sidebar-item ' + (isActive ? 'selected' : '')}>
        <LayoutDashboard size={17} strokeWidth={1.8} />总览</NavLink>
      <button className="overview-expand" aria-label={expanded ? '收起账户导航' : '展开账户导航'}
        aria-expanded={expanded} aria-controls="overview-accounts" onClick={() => setExpanded(v => !v)}>
        <ChevronDown size={15} className={expanded ? '' : 'collapsed'} />
      </button>
    </div>
    <div className={'overview-accounts ' + (expanded ? 'expanded' : '')} id="overview-accounts" inert={!expanded} aria-hidden={!expanded}>
      <div className="overview-accounts-inner">
      {accountKeys.map((key, i) => <NavLink key={key} to={'/accounts/' + key} onClick={onNavigate}
        className={({ isActive }) => 'account-nav-item ' + (isActive ? 'selected' : '')}>
        <span className={'account-nav-dot share-' + i}><CreditCard size={13} /></span>
        <span>{profiles[key].name}</span>
      </NavLink>)}
      </div>
    </div>
  </div>
}
