export type AgentRow = {
  id: string
  type: string
  description: string
  status: string
  parentId?: string
  tokenCount: number
  startTime: number
}

declare module 'claude-code' {
  interface PluginState {
    subagents: { agents: Shaped<AgentRow[]>; now: number; isOpen: boolean; expanded: string }
  }
}
