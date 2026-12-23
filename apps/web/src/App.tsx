import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { CreditCard, Menu, Search, X, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { api } from './workbench/api'
import { WorkspaceContext } from './workbench/context'
import { navigation, StatusIcon } from './workbench/navigation'
import { Dashboard } from './workbench/Dashboard'
import { SavingsMarketPage } from './workbench/SavingsMarket'
import { AccountDetail } from './workbench/AccountDetail'
import { OverviewNavigation } from './workbench/OverviewNavigation'
import { accountKeys } from './workbench/account-series'
import { AccountTheme } from './workbench/card-theme'
import { DailyPage, HistoryPage, InsightsPage, PlanPage } from './workbench/Pages'
import { HelpPage, SettingsPage } from './workbench/Settings'
import { PlanForm, RecordForm } from './workbench/Forms'
import { Button, Dialog, Input } from './workbench/ui'
import { localToday, type Workspace } from './workbench/types'

function actionFeedback(type: string, payload: unknown): { title: string; description?: string } {
  const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>
  const date = typeof p.date === 'string' ? p.date : ''
  switch (type) {
    case 'record': return p.replace
      ? { title: '余额记录已更新', description: date + ' 的三卡余额已保存到本地工作区。' }
      : { title: '余额已保存', description: (date ? date + ' ' : '') + '的三卡余额已写入本地账本。' }
    case 'deleteRecord': return { title: '余额记录已删除', description: (date ? date + ' ' : '') + '的记录已从工作区移除。' }
    case 'plan': return { title: '分配方案已保存', description: '三卡建议、预测区间与模型依据已保存到本地工作区。' }
    case 'settings': {
      if ('accountProfiles' in p || 'cardTypes' in p || 'cardFrost' in p)
        return { title: '三卡资料已保存', description: '卡名、银行、尾号、类别、卡面与雾化效果已更新' + (typeof p.cardFrost === 'number' ? `（雾化 ${p.cardFrost}px）` : '') + '。' }
      if ('cycleDay' in p) return { title: '收入日已保存', description: `新周期将按每月 ${p.cycleDay} 日的收入日计算。` }
      if ('theme' in p) return { title: '外观主题已切换', description: '新的浅色/深色/跟随系统设置已保存。' }
      return { title: '设置已保存' }
    }
    case 'engine': return p.id === 'auto'
      ? { title: '已恢复自动选择', description: '后续计划将按历史回测误差自动选择模型版本。' }
      : { title: '模型版本已切换', description: '后续生成计划将使用所选模型版本，历史计划保持不变。' }
    case 'widget': return { title: p.id ? '视图已更新' : '视图已添加', description: '自定义分析视图已保存到本地工作区。' }
    case 'removeWidget': return { title: '视图已移除', description: '余额、周期和预测记录未受影响。' }
    case 'advice': return { title: 'AI 建议已发布', description: '最新建议已加入总览的模型观察轮播。' }
    case 'removeAdvice': return { title: 'AI 建议已移除' }
    case 'clearAdvice': return { title: 'AI 建议已清空', description: '实时模型信号不受影响。' }
    case 'restore': return { title: '工作区已恢复', description: '已用备份替换当前工作区，页面数据已更新。' }
    default: return { title: '已更新工作区' }
  }
}

export default function App() {
  const client = useQueryClient()
  const query = useQuery({ queryKey: ['workspace'], queryFn: api.load, refetchInterval: 15000, retry: 1 })
  const workspace = query.data
  const { pathname } = useLocation()
  const [record, setRecord] = useState<string | null>(null), [plan, setPlan] = useState<string | null>(null)
  const [mobile, setMobile] = useState(false), [searchOpen, setSearchOpen] = useState(false), [search, setSearch] = useState('')
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearchOpen(v => !v); setSearch('') }
    }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  }, [])
  useEffect(() => {
    const theme = workspace?.state.settings.theme || 'system'
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => document.documentElement.classList.toggle('dark', theme === 'dark' || (theme === 'system' && media.matches))
    apply(); media.addEventListener('change', apply); return () => media.removeEventListener('change', apply)
  }, [workspace?.state.settings.theme])
  async function act(type: string, payload: unknown = {}): Promise<boolean> {
    try {
      const next = await api.action(type, payload)
      client.setQueryData<Workspace>(['workspace'], next)
      const message = actionFeedback(type, payload)
      toast.success(message.title, { id: 'workspace-action', description: message.description })
      return true
    } catch (error) {
      const title = ['record', 'plan', 'settings', 'widget', 'restore'].includes(type) ? '保存失败' : '操作失败'
      toast.error(title, { id: 'workspace-action', description: (error as Error).message || '请检查输入后重试。' })
      return false
    }
  }
  if (!workspace) return <div className="loading-screen">{query.isError ? <><h2>无法加载工作区</h2><p>请确认本地服务已启动。</p><Button onClick={() => query.refetch()}>重试</Button></> : '正在加载工作区…'}</div>
  const openSearch = () => { setSearch(''); setMobile(false); setSearchOpen(true) }
  return <AccountTheme profiles={workspace.report.accountProfiles} frost={workspace.state.settings.cardFrost}><WorkspaceContext.Provider value={{ ...workspace, act,
    openRecord: (date = localToday()) => setRecord(date), openPlan: (date = workspace.report.currentBounds.start) => setPlan(date) }}>
    <div className="workspace-shell">
      {mobile && <button className="mobile-overlay" aria-label="关闭导航" onClick={() => setMobile(false)} />}
      <aside className={'workspace-sidebar ' + (mobile ? 'sidebar-open' : '')}>
        <Link to="/" className="workspace-brand" onClick={() => setMobile(false)}><span className="brand-icon"><Wallet size={20} /></span>
          <span><b>Trisave</b><small>三卡储蓄 · 个人资金工作台</small></span></Link>
        <Button className="mobile-close" variant="ghost" size="icon" onClick={() => setMobile(false)} aria-label="关闭导航"><X size={17} /></Button>
        <div className="sidebar-divider" />
        <Button className="sidebar-search" variant="outline" size="sm" onClick={openSearch}><Search size={15} />搜索页面 <kbd>Ctrl K</kbd></Button>
        <nav aria-label="主导航">{navigation.map(group => <div className="nav-section" key={group.label}>
          <div className="nav-section-title">{group.label}</div>
          {group.items.map(({ path, label, icon: Icon }) => path === '/'
            ? <OverviewNavigation key={path} profiles={workspace.report.accountProfiles} pathname={pathname} onNavigate={() => setMobile(false)} />
            : <NavLink key={path} to={path} end onClick={() => setMobile(false)}
              className={({ isActive }) => 'sidebar-item ' + (isActive ? 'selected' : '')}><Icon size={17} strokeWidth={1.8} />{label}</NavLink>)}
        </div>)}</nav>
        <div className="sidebar-footer"><StatusIcon size={15} /><span>{workspace.scenario === 'stress' ? '场景测试工作区' : workspace.mode === 'development' ? '开发工作区' : '本地工作区'}</span><i /></div>
      </aside>
      <div className="workspace-main">
        <header className="mobile-topbar">
          <Button variant="ghost" size="icon" aria-label="打开导航" onClick={() => setMobile(true)}><Menu size={18} /></Button>
          <Button variant="ghost" size="icon" aria-label="搜索页面" onClick={openSearch}><Search size={18} /></Button>
        </header>
        <main className="workspace-content"><Routes>
          <Route path="/" element={<Dashboard />} /><Route path="/daily" element={<DailyPage />} />
          <Route path="/savings" element={<SavingsMarketPage />} />
          <Route path="/accounts/:account" element={<AccountDetail />} />
          <Route path="/plan" element={<PlanPage />} /><Route path="/insights" element={<InsightsPage />} />
          <Route path="/history" element={<HistoryPage />} /><Route path="/settings" element={<SettingsPage />} />
          <Route path="/settings/help" element={<HelpPage />} /><Route path="*" element={<Dashboard />} />
        </Routes></main>
      </div>
    </div>
    {record && <RecordForm date={record} close={() => setRecord(null)} />}
    {plan && <PlanForm date={plan} close={() => setPlan(null)} />}
    <Dialog open={searchOpen} onClose={() => setSearchOpen(false)} title="搜索页面" description="快速前往工作区功能">
      <Input autoFocus placeholder="输入页面名称" value={search} onChange={e => setSearch(e.target.value)} />
      <div className="search-results">{[
        ...navigation.flatMap(g => g.items),
        ...accountKeys.map(key => ({ path: '/accounts/' + key, label: workspace.report.accountProfiles[key].name, icon: CreditCard })),
      ].filter(n => n.label.includes(search.trim())).map(({ path, label, icon: Icon }) =>
        <Link key={path} to={path} onClick={() => setSearchOpen(false)}><Icon size={16} />{label}</Link>)}</div>
    </Dialog>
  </WorkspaceContext.Provider></AccountTheme>
}
