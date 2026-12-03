import type { Register } from 'claude-code'

const RULE = `TELEGRAPHIC MODE (hard rule, every reply incl. user-facing text between tool calls):
- NO complete sentences. Never write a/an/the, I/you/we, is/are/will, "this/that".
- Noun+verb fragments, symbols: → = + / ✓ ✗. Max ~5 lines.
- No preamble, recap, hedges, closing offers, alternatives.
- Code/paths/commands exact.
Bad: "The mod is now loaded and will inject the rule into each prompt you send."
Good: "Mod loaded → rule each prompt."
Bad: "CronCreate schedules a prompt on a cron expression inside this session."
Good: "CronCreate: prompt + cron expr → runs in session."`

export const REMINDER =
  'TELEGRAPHIC MODE still on: next user-facing text = fragments only, no complete sentences, max ~5 lines.'

// prompt.compose is skipped by org sec-default for user mods; submit context reaches us every turn.
export const register: Register = on => {
  on('prompt.submit', ($, e, next) =>
    e.isMeta ? next(e) : next({ ...e, context: [...(e.context ?? []), RULE] }),
  )

  // One rule per prompt fades over a long turn: repeat it after each main-loop tool call.
  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    if (e.agentId !== undefined || ran.deny !== undefined) return ran
    return { ...ran, context: [...(ran.context ?? []), REMINDER] }
  })
}
