import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { AgentRow } from '../types'

const PANE = 'subagents'
const agents = atom({ plugin: 'subagents', key: 'agents' } as const, [], { shape: 'agents-1' })
const now = atom({ plugin: 'subagents', key: 'now' } as const, 0)
const isOpen = atom({ plugin: 'subagents', key: 'isOpen' } as const, false)

const expanded = atom({ plugin: 'subagents', key: 'expanded' } as const, '')
const SHOWN_MESSAGES = 12

const ICON: Record<string, string> = {
  pending: '…', running: '▶', waiting: '⏸', idle: '○', completed: '✓', failed: '✗', killed: '■',
}
const ACTIVE = new Set(['pending', 'running', 'waiting', 'idle'])

const age = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m${s % 60}s` : `${Math.floor(s / 3600)}h`
}
const kTok = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`)

// Truth is the engine's pane list: an open can answer isPlaced false and still show later.
async function syncOpen($: EngineInterface) {
  const shown = (await $.ui.panes()).some(p => p.id === PANE && p.isShown)
  await update($, isOpen, () => shown)
}

async function showPane($: EngineInterface) {
  await $.ui.open({ id: PANE, title: 'Subagents' })
  await syncOpen($)
}

async function togglePane($: EngineInterface) {
  const shown = (await $.ui.panes()).some(p => p.id === PANE && p.isShown)
  if (shown) await $.ui.close({ id: PANE })
  else await $.ui.open({ id: PANE, title: 'Subagents' })
  await syncOpen($)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'subagents', description: 'Show this session\'s subagents in a pane' })
    const poll = async () => {
      const list = await $.agent.list()
      const rows: AgentRow[] = list.map(({ id, type, description, status, parentId, tokenCount, startTime }) => ({
        id, type, description, status, parentId, tokenCount, startTime,
      }))
      await update($, agents, () => rows)
      await update($, now, () => Date.now())
      await syncOpen($)
    }
    void poll()
    $.clock.every(2000, poll)
    void showPane($)
    return next(e)
  })

  on('command.run', { command: 'subagents' }, async $ => {
    await showPane($)
    return { text: 'Subagents pane opened.' }
  })

  on('ui.close', async ($, e, next) => {
    const result = await next(e)
    if (e.id === PANE) await update($, isOpen, () => false)
    return result
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const { Box, Text, Button } = $.ui.resolve(e)
    const active = (await read($, agents)).filter(a => ACTIVE.has(a.status)).length
    const open = await read($, isOpen)

    return (
      <Box flexDirection="row" gap={1}>
        <Button key="toggle" label={`${open ? 'Hide' : 'Show'} subagents ${active}`}
          variant={active > 0 ? 'primary' : undefined}
          onPress={() => togglePane($)} />
        {active > 0 && <Text dimColor>running</Text>}
      </Box>
    )
  })

  // Seat this row right under ponytail's when that plugin draws one.
  on('ui.render', { component: 'AbovePromptList' }, ($, e, next) => {
    const { rows } = e.props
    const mine = rows.find(r => r.plugin === 'subagents')
    if (!mine || !rows.some(r => r.plugin === 'ponytail')) return next(e)
    const rest = rows.filter(r => r !== mine)
    rest.splice(rest.findIndex(r => r.plugin === 'ponytail') + 1, 0, mine)
    return next({ ...e, props: { ...e.props, rows: rest } })
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const list = await read($, agents)
    const openId = await read($, expanded)
    const t = (await read($, now)) || Date.now()
    const live = list.filter(a => ACTIVE.has(a.status))
    const done = list.filter(a => !ACTIVE.has(a.status))
    const room = Math.max(1, (e.viewport?.rows ?? 24) - 5)
    const shown = [...live, ...done.slice().reverse()].slice(0, room)
    const width = Math.max(20, (e.props.bodyColumns ?? 80) - 4)
    const clip = (text: string) => {
      const one = text.replace(/\s+/g, ' ').trim()
      return one.length > width ? `${one.slice(0, width - 1)}…` : one
    }
    // Read in the drawing: the 2s poll rewrites `agents`, which redraws this and refreshes it.
    const found = openId ? await $.session.messages({ agentId: openId, last: SHOWN_MESSAGES }) : []
    const transcript = 'deny' in found
      ? <Text dimColor>Transcript unavailable: {found.deny}</Text>
      : found.length === 0
        ? <Text dimColor>No messages yet.</Text>
        : found.map((m, i) => (
          <Box key={`m${i}`} flexDirection="column">
            {m.text.trim() !== '' && (
              <Text color={m.role === 'assistant' ? 'cyan' : undefined}>
                {m.role === 'assistant' ? '◆ ' : '› '}{clip(m.text)}
              </Text>
            )}
            {m.toolUses.map((u, j) => <Text key={`u${i}-${j}`} dimColor>  ⚙ {u.tool}</Text>)}
          </Box>
        ))

    return (
      <Box flexDirection="column">
        <Text bold>{live.length} active · {done.length} finished</Text>
        {list.length === 0 && <Text dimColor>No subagents yet.</Text>}
        {shown.map(a => (
          <Box key={a.id} flexDirection="column">
            <Button key={a.id} plain onPress={() => update($, expanded, id => (id === a.id ? '' : a.id))}>
              {a.id === openId ? '▾' : '▸'} {ICON[a.status] ?? '?'} {a.parentId ? '↳ ' : ''}{a.type} · {a.description}{' '}
              <Text dimColor>{kTok(a.tokenCount)} tok · {age(t - a.startTime)}</Text>
            </Button>
            {a.id === openId && <Box flexDirection="column" paddingLeft={2}>{transcript}</Box>}
          </Box>
        ))}
      </Box>
    )
  })
}
