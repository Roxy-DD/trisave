import { useEffect, useState } from 'react'
import { Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Button, Card, CardHeader, Field } from './ui'
import { Select } from './Select'

type McpSession = { pid: number; clientName: string; clientVersion: string; protocolVersion: string; transport: string; connectedAt: string; lastSeenAt: string; lastMethod: string }
type McpStatus = { connected: boolean; activeSessions: number; ttlMs: number; checkedAt: string; sessions: McpSession[] }
type Integration = { command: string; args: string[]; tools: string[]; status?: McpStatus }
const stateLabels = { checking: '正在检查 MCP 状态', connected: 'MCP 已连接', disconnected: 'MCP 未连接', unknown: 'MCP 状态异常' }
function clock(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return [date.getHours(), date.getMinutes(), date.getSeconds()].map(n => String(n).padStart(2, '0')).join(':')
}
export function IntegrationSettings() {
  const [info, setInfo] = useState<Integration | null>(null)
  const [status, setStatus] = useState<McpStatus | null>(null)
  const [loadError, setLoadError] = useState('')
  const [format, setFormat] = useState<'json' | 'codex'>('json')
  const [message, setMessage] = useState('')
  useEffect(() => {
    let active = true
    async function refresh() {
      try {
        const response = await fetch('/api/integrations', { cache: 'no-store' })
        if (!response.ok) throw new Error('HTTP ' + response.status)
        const next = await response.json() as Integration
        if (!active) return
        setInfo(next); setStatus(next.status ?? null); setLoadError('')
      } catch {
        if (!active) return
        setStatus(null); setLoadError('无法读取 MCP 服务状态，请确认本地服务正在运行。')
      }
    }
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, 3000)
    return () => { active = false; window.clearInterval(timer) }
  }, [])
  const sessionState: keyof typeof stateLabels = loadError ? 'unknown' : !info || !status ? 'checking' : status.connected ? 'connected' : 'disconnected'
  const sessions = status?.sessions ?? []
  const primary = sessions[0]
  const clients = sessions.map(s => s.clientName + (s.clientVersion ? ' ' + s.clientVersion : '')).join('、')
  const detail = sessionState === 'connected'
    ? `${sessions.length} 个活动会话：${clients || 'AI 客户端'}${primary?.protocolVersion ? ' · 协议 ' + primary.protocolVersion : ''} · 最近心跳 ${clock(primary?.lastSeenAt || '')}`
    : sessionState === 'disconnected'
      ? '配置已生成，但当前没有 AI 客户端连接。把下方配置添加到支持 MCP 的客户端并完成初始化后，这里会自动显示为已连接。'
      : sessionState === 'unknown' ? loadError : '正在检查本地 MCP 服务是否有活动连接…'
  const config = !info ? '' : format === 'json'
    ? JSON.stringify({ mcpServers: { trisave: { command: info.command, args: info.args } } }, null, 2)
    : '[mcp_servers.trisave]\ncommand = ' + JSON.stringify(info.command) + '\nargs = ' + JSON.stringify(info.args)
  async function copy() {
    try {
      await navigator.clipboard.writeText(config)
      setMessage('配置已复制。')
      toast.success('MCP 配置已复制', { description: '可粘贴到支持 stdio MCP 的客户端中。' })
    } catch {
      setMessage('复制失败，可选中下方配置手动复制。')
      toast.error('复制失败', { description: '可选中下方配置并手动复制。' })
    }
  }
  return <Card><CardHeader title="AI 与 MCP" description="让支持 MCP 的 AI 客户端读取账本、预览分配、添加分析视图，并在总览留下近期建议。"
    action={info ? <Button variant="outline" onClick={copy}><Copy size={15} />复制配置</Button> : undefined} />
    <div className={'mcp-status-panel mcp-status-' + sessionState} role="status" aria-live="polite" data-state={sessionState}>
      <span className={'mcp-status-badge ' + sessionState}><i aria-hidden="true" />{stateLabels[sessionState]}</span>
      <p className="mcp-status-detail">{detail}</p>
    </div>
    <Field label="客户端配置格式"><Select label="客户端配置格式" value={format} onChange={v => { setFormat(v); setMessage('') }}
      options={[{ value: 'json', label: '通用 MCP JSON' }, { value: 'codex', label: 'Codex TOML' }]} /></Field>
    {info && <><p className="card-footnote">配置由当前运行的服务实时生成：Node 可执行文件、当前目录的 mcp-server.js 路径、模式与场景都来自本次启动，不会写死在源码里；移动发布目录或重启到其他模式后会自动更新。</p>
      <textarea className="integration-config" readOnly value={config} aria-label="MCP 配置" rows={format === 'json' ? 13 : 4} />
      <p className="card-footnote">可用工具 {info.tools.join(' · ')}</p></>}
    {message && <p role="status" className="card-footnote">{message}</p>}
    <p className="card-footnote">状态由本地 MCP 服务心跳实时检测，每 3 秒刷新。本页面只提供接入配置，当前没有内置的 AI 对话或模型供应商连接。</p>
  </Card>
}
