import type { Workspace } from './types'
async function request<T>(url: string, payload?: unknown): Promise<T> {
  const response = await fetch(url, payload === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || '操作失败')
  return data as T
}
export const api = {
  load: () => request<Workspace>('/api/workbench'),
  action: (type: string, payload: unknown = {}) => request<Workspace>('/api/actions', { type, payload }),
  preview: (date: string, income: number) => request<{ start: string; end: string; plan: { c1: number; c2: number; c3: number } }>('/api/preview', { date, income }),
  importPreview: (data: unknown) => request<{ cycles: number; observations: number; widgets: number }>('/api/import/preview', data),
}
