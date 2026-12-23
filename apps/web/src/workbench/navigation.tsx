import { Activity, BookOpen, CalendarDays, ChartNoAxesCombined, LayoutDashboard, Layers3, Settings, WalletCards, TrendingUp } from 'lucide-react'
export const navigation = [
  { label: '工作台', items: [
    { path: '/', label: '总览', icon: LayoutDashboard },
    { path: '/daily', label: '每日余额', icon: CalendarDays },
    { path: '/plan', label: '分配规划', icon: WalletCards },
  ] },
  { label: '分析', items: [
    { path: '/savings', label: '长期储蓄分析', icon: TrendingUp },
    { path: '/insights', label: '模型分析', icon: ChartNoAxesCombined },
    { path: '/history', label: '历史台账', icon: Layers3 },
  ] },
  { label: '工作区', items: [
    { path: '/settings', label: '设置', icon: Settings },
    { path: '/settings/help', label: '帮助中心', icon: BookOpen },
  ] },
]
export const StatusIcon = Activity
