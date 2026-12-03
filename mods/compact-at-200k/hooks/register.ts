import type { Register } from 'claude-code'

const LIMIT = 200_000
const CELLS = 10
// shortcut: count resets when the mod reloads, move to $.state if that matters
let count = 0
// True from asking for a compaction until the context is measured under LIMIT again,
// so a compaction that did not shrink it is not asked for again every turn.
let isAsked = false

const k = (n: number) => `${Math.round(n / 1000)}k`

// e.g. "ctx ▓▓▓▓░░░░░░ 84k/200k · compacted ×1"
export const meter = (tokens: number, compactions: number) => {
  const filled = Math.min(CELLS, Math.round((tokens / LIMIT) * CELLS))
  const bar = '▓'.repeat(filled) + '░'.repeat(CELLS - filled)
  const tail = compactions ? ` · compacted ×${compactions}` : ''
  return `ctx ${bar} ${k(tokens)}/${k(LIMIT)}${tail}`
}

export const register: Register = (on) => {
  on('session.measure', async ($, e, next) => {
    const result = await next(e)
    const tokens = e.context.tokens ?? 0
    if (tokens < LIMIT) {
      if (isAsked) count++
      isAsked = false
      $.ui.status(meter(tokens, count))
      return result
    }
    $.ui.status(meter(tokens, count))
    if (isAsked) return result
    isAsked = true

    // /compact as a command, not $.session.compact: VS Code and other SDK hosts lack that call.
    // It queues until the session is idle. From a timer: it rejects inside a hook a turn waits on.
    $.clock.after(0, () => {
      $.command.run({ command: 'compact' }).catch((err) => {
        isAsked = false
        const why = err instanceof Error ? err.message : String(err)
        $.ui.status(`${meter(tokens, count)} · compact failed: ${why}`)
      })
    })
    return result
  })
}
