import { createContext, useContext } from 'react'
import type { Workspace } from './types'
export type WorkbenchContext = Workspace & {
  /** Returns true when the local workspace write succeeded; failures are surfaced with a toast. */
  act: (type: string, payload?: unknown) => Promise<boolean>
  openRecord: (date?: string) => void
  openPlan: (date?: string) => void
}
export const WorkspaceContext = createContext<WorkbenchContext | null>(null)
export function useWorkspace() {
  const context = useContext(WorkspaceContext)
  if (!context) throw new Error('工作区尚未加载')
  return context
}
