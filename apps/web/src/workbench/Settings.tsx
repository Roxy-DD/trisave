import { useEffect, useState, type FormEvent } from 'react'
import { BookOpen, ChevronDown, Search } from 'lucide-react'
import { toast } from 'sonner'
import { useWorkspace } from './context'
import { api } from './api'
import { Badge, Button, Card, CardHeader, Dialog, Field, Input } from './ui'
import { ExportLinks } from './Pages'
import type { State } from './types'
import { AccountSettings } from './Accounts'
import { IntegrationSettings } from './IntegrationSettings'
import { CycleDayPicker, Select } from './Select'

const guide = [
  { title: '开放 API 文档', body: ['本地服务提供 OpenAPI 3.1 文档。HTTP 输入金额使用元（每日余额可到分、规划资金为整数元），工作区、趋势和分析响应使用整数分。', '日期采用 YYYY-MM-DD。周期结束日不包含在周期内。仅新版完整备份 JSON（schemaVersion 2）可用于恢复工作区。', 'MCP 使用 stdio JSON-RPC，提供账本、储蓄分析、模型复盘、预测走势、视图和 AI 建议工具；金额输出为分。'] },
  { title: '快速开始', body: ['在分配规划中输入本期总资金，查看模型建议并按实际情况分配三卡。', '每天记录三张卡的真实余额。无需单独说明收入、支出或卡间过账。', '下期资金已知时生成下一期计划。系统保留历史并逐步更新预测。'] },
  { title: '三张卡怎么用', body: ['卡1负责日常消费，每期必须分配且至少一元；卡2用于备用及专属开支，可为零，卡1用完后也可承接消费。', '卡3用于长期储蓄，规划时默认保留。实际动用卡3后直接记录余额即可；月末可将消费卡余款转入卡3。', '默认卡1为 II 类卡、卡2与卡3为 I 类卡，可在设置中修改类别与卡面资料。'] },
  { title: '周期与每日余额', body: ['默认每月 1 日开始自然月。可设置 1–31 日作为收入日，短月份取当月最后一天；已有计划的边界保持，新周期才使用新收入日。', '每日余额记录可精确到分。同一天已有不同余额时须明确确认覆盖；台账支持年份、月份、日期联动筛选。', '台账使用真实分页，默认每页 20 条，可切换 10/20/50 条；修改上级筛选会清空下级筛选并回到第一页。'] },
  { title: '余额与净变化', body: ['例如昨天三卡合计 1,000 元，今天 900 元，只能确定期间净减少 100 元。', '如果期间同时有收入和支出，仅凭余额无法拆分两者。卡间转账在三卡合计中相互抵消。', '漏记日期时，变化覆盖两次记录之间的整个期间。精确核算周期净变化需要周期开始前一天与结束前一天的余额。'] },
  { title: '分配与预测', body: ['模型根据历史消费卡净回撤、余额变化和冷启动先验估计资金需求，分配使用整数元并保证三卡合计等于资金总额。', '预测目标为三卡合计净变化。开销走势显示 25%/50%/75%/95% 模拟范围与当前期间预测；今天、本周、本月尚未结束，黑点只是已记录部分，不是最终结果。', '预测样本只使用同周期内连续日期；区间来自历史重采样，尚未独立校准真实覆盖率。预测不保证命中或收益。'] },
  { title: '模型可靠性与实时信号', body: ['可靠性由完整周期回测实时计算：尚无回测为「尚待验证」，样本或命中不足为「参考性有限」，样本充足且覆盖稳定为「参考性较好」，其余为「参考性中等」。', '总览的模型信号随余额、计划、预测、回测和近1月储蓄变化实时生成，包含事实、具体建议与把握程度。', '模型会自动比较版本表现，达到最低样本且误差改善时才切换；也可以在设置中手动固定版本并恢复自动选择。'] },
  { title: '模型观察与 AI 建议', body: ['「模型观察」每次显示一条内容，约 6 秒自动轮换；鼠标悬停或键盘焦点进入时暂停，可用圆点和上一条/下一条按钮切换。', '程序信号是规则对实时事实与模型数值的组织，不是大模型自由生成；AI 顾问建议必须由外部 AI 通过 MCP publish_advice 发布。', 'AI 建议每次可发布 1–5 条，工作区只保留最新 4 条；可在轮播中移除单条建议。建议不保证准确或收益。'] },
  { title: '图表、轮播与缩放', body: ['所有带坐标轴的数据图使用 SVG 渲染并支持通用缩放：滚轮以指针位置为中心缩放、放大/缩小/复位按钮、放大后按住拖动平移、双击复位；最少保留 5 个数据点。', '切换预测周期或范围时保留上一张图，固定高度并在原位更新，只显示「更新中…」提示，不闪烁、不改变卡片高度。', '缩放只查看当前已获取的数据范围，不会生成更细粒度记录；切换周期/区间/视图配置自动复位，同一数据切换账户或增长/回撤模式时保留窗口。'] },
  { title: '外观、卡面与设置', body: ['卡面使用上层磨砂雾化且不缩放图片，强度可调范围为 0–32 px（默认 16 px）；可设置卡名、机构、尾号、I/II 类卡、卡面图片及主题色。', '外观可切换浅色、深色或跟随系统主题；下拉与日期选择器使用浮层，不会撑高页面。', '设置中还可查看导出入口、模型版本、真实 MCP 连接状态与帮助说明。'] },
  { title: 'AI 与 MCP 连接', body: ['设置页「AI 与 MCP」显示真实 stdio MCP 会话状态：未连接为琥珀色，客户端完成 initialize 后变为绿色「MCP 已连接」，显示会话数、客户端版本、协议版本与心跳。', 'MCP 服务每 3 秒续写心跳，超过 15 秒未更新的会话过期；网页每 3 秒刷新。客户端退出或关闭输入流后自动恢复未连接。', '工作台不内置 AI、不连接银行、不执行转账。通过 MCP 发布的 AI 建议和声明式视图会写入当前工作区并进入备份。'] },
  { title: '导入、导出与隐私', body: ['JSON 完整备份可恢复并替换当前工作区；CSV 与 AI 数据包供分析，分析报告可打印为 PDF。CSV 和 AI 数据包不支持恢复。', 'AI 数据包包含财务金额、日期、预测、回测、信号与近期建议；分享前请自行确认接收方。', '开发、正式与场景测试工作区相互独立。银行 PDF、通用 CSV 和支付账单导入保留为后续扩展。'] },
  { title: '常见问题', body: ['为什么预测区间很宽？可能是完整样本少、波动大、缺记或区间较宽的不确定性；宽区间不代表准确。', '为什么没有命中率？回测需要已有计划预测、周期开始前一天和结束前一天的余额，且周期已经结束。', '为什么 MCP 显示未连接？需要支持本地 stdio MCP 的客户端实际初始化；仅生成配置或打开设置页不会改变状态。', '点击放大后为什么不能继续放大或缩小？已到最细 5 个点或完整范围时按钮会禁用，也可以双击图表复位。'] },
]
export function HelpPage() {
  const [search, setSearch] = useState('')
  const sections = guide.filter(g => (g.title + g.body.join('')).includes(search.trim()))
  return <div className="page-stack"><div className="page-heading"><div><h1>帮助中心</h1><p>三卡使用指南与模型计算口径</p></div><BookOpen size={22} /></div>
    <div className="table-search"><Search size={16} /><Input placeholder="搜索帮助内容" value={search} onChange={e => setSearch(e.target.value)} /></div>
    <div className="help-layout"><nav className="help-nav">{sections.map((g, i) => <a key={g.title} href={'#help-' + i}
      onClick={e => { e.preventDefault(); const el = document.getElementById('help-' + i) as HTMLDetailsElement | null; if (el) { el.open = true; el.scrollIntoView({ behavior: 'smooth' }) } }}>{g.title}</a>)}</nav>
      <div className="help-content">{sections.map((g, i) => <details className="help-item" key={g.title} id={'help-' + i} open={search ? true : undefined}>
          <summary>{g.title}<ChevronDown size={16} /></summary><ol>{g.body.map(p => <li key={p}>{p}</li>)}</ol>
          {g.title === '开放 API 文档' && <><div className="table-scroll"><table className="ui-table"><thead><tr><th>接口</th><th>用途</th></tr></thead><tbody>
            {[
              ['GET /api/workbench', '读取工作区和分析'], ['POST /api/actions', '记录、设置、计划和视图操作'],
              ['POST /api/preview', '预览分配'], ['GET /api/forecast/trend', '按日、周、月、年读取预测走势'],
              ['POST /api/import/preview', '校验备份'], ['GET /api/exports', '导出备份、CSV、AI 数据和报告'],
              ['GET /api/integrations', '读取 MCP 配置、工具与真实连接状态'], ['GET /api/openapi', '读取 OpenAPI 3.1 文档']
            ].map(([route, purpose]) => <tr key={route}><td><code>{route}</code></td><td>{purpose}</td></tr>)}
          </tbody></table></div><a className="card-link" href="/api/openapi" target="_blank" rel="noreferrer">查看 OpenAPI JSON</a></>}</details>)}
        {!sections.length && <p className="quiet-note">没有匹配的帮助内容。</p>}</div></div>
  </div>
}
export function SettingsPage() {
  const { state, report, act } = useWorkspace()
  const [day, setDay] = useState(state.settings.cycleDay)
  const [restore, setRestore] = useState<{ data: State; counts: { cycles: number; observations: number; widgets: number } } | null>(null)
  const [error, setError] = useState('')
  const [savingDay, setSavingDay] = useState(false), [restoring, setRestoring] = useState(false)
  useEffect(() => { setDay(state.settings.cycleDay) }, [state.settings.cycleDay])
  async function fileSelected(file?: File) {
    if (!file) return
    try {
      const data = JSON.parse(await file.text()) as State
      const counts = await api.importPreview(data)
      setError(''); setRestore({ data, counts })
    } catch (e) {
      const message = (e as Error).message
      setError(message)
      toast.error('备份文件无法导入', { description: message })
    }
  }
  async function saveCycle(e: FormEvent) {
    e.preventDefault()
    if (savingDay) return
    setSavingDay(true)
    await act('settings', { cycleDay: day })
    setSavingDay(false)
  }
  async function confirmRestore() {
    if (!restore || restoring) return
    setRestoring(true)
    const restored = await act('restore', restore.data)
    setRestoring(false)
    if (restored) setRestore(null)
  }
  const modelOptions = [{ value: 'auto', label: '自动选择' },
    ...report.engines.map(e => ({ value: e.id, label: `${e.label} · ${e.version}` }))]
  return <div className="page-stack"><div className="page-heading"><div><h1>设置</h1><p>周期、外观与工作区管理</p></div></div>
    <AccountSettings />
    <Card><CardHeader title="周期设置" description="已有计划的边界保持不变，新周期使用设置的收入日。" />
      <form className="settings-form" onSubmit={saveCycle}>
        <Field label="每月收入日"><CycleDayPicker value={day} onChange={setDay} /></Field>
        <Button disabled={savingDay}>{savingDay ? '保存中…' : '保存周期'}</Button>
      </form><p className="card-footnote">设为 1 即自然月。短月份按最后一天处理。</p>
    </Card>
    <Card><CardHeader title="外观" description="使用 shadcn/ui Neutral 主题。" />
      <div className="inline-actions">{(['system', 'light', 'dark'] as const).map((t, i) => <Button key={t} variant={state.settings.theme === t ? 'primary' : 'outline'}
        onClick={() => act('settings', { theme: t })}>{['跟随系统', '浅色', '深色'][i]}</Button>)}</div>
    </Card>
    <Card><CardHeader title="导入与导出" description="备份、分析数据与可打印报告。"
      action={<label className="file-button file-button-header">导入工作区备份<input type="file" accept=".json,application/json" onChange={e => { fileSelected(e.target.files?.[0]); e.target.value = '' }} /></label>} /><ExportLinks />
      {error && <p className="form-error" role="alert">{error}</p>}
    </Card>
    <Card><CardHeader title="帮助中心" description="查看三卡规则、日常操作和预测说明。" />
      <a className="card-link" href="#/settings/help"><BookOpen size={16} />打开帮助中心</a>
    </Card>
    <IntegrationSettings />
    <Card><CardHeader title="模型管理" description="自动模式根据历史预测误差选择版本。手动指定适用于比较实验。"
      action={<div className="card-header-actions model-mode-actions"><Badge tone={state.engineMode === 'auto' ? 'success' : 'neutral'}>{state.engineMode === 'auto' ? '自动模式' : '指定版本'}</Badge>
        {state.engineMode !== 'auto' && <Button variant="outline" size="sm" onClick={() => act('engine', { id: 'auto' })}>恢复自动选择</Button>}</div>} />
      <Field label="模型选择"><Select label="模型选择" value={state.engineMode === 'auto' ? 'auto' : state.engine}
        options={modelOptions} onChange={value => { void act('engine', { id: value }) }} /></Field>
    </Card>
    <Dialog open={Boolean(restore)} onClose={() => { if (!restoring) setRestore(null) }} title="恢复工作区" description="恢复将替换当前新版工作区，请先导出备份。">
      <p>周期 {restore?.counts.cycles} 个 · 余额 {restore?.counts.observations} 条 · 视图 {restore?.counts.widgets} 个</p>
      <div className="dialog-actions"><Button variant="outline" disabled={restoring} onClick={() => setRestore(null)}>取消</Button>
        <Button variant="destructive" disabled={restoring} onClick={() => { void confirmRestore() }}>{restoring ? '恢复中…' : '确认恢复'}</Button></div>
    </Dialog>
  </div>
}
