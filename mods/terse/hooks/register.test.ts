import { expect, test } from 'claude-code/testing'
import { REMINDER } from './register'

test('reminder follows a main-loop tool call and keeps earlier context', async ($, on) => {
  on('tool.call', () => ({ result: {}, context: ['earlier'] }))
  const ran = await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(ran.context).toEqual(['earlier', REMINDER])
})

test('subagent calls get no reminder', async ($, on) => {
  on('tool.call', () => ({ result: {} }))
  const ran = await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'a1' })
  expect(ran.context).toBeUndefined()
})

test('a denied call stays denied', async ($, on) => {
  on('tool.call', () => ({ deny: 'no' }))
  const ran = await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(ran.deny).toBe('no')
})
