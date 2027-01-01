import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import SystemPrompt, { PERSONA_PREFIX_SECTION, renderPrompt } from '@deepseek-ai/dsh-system-prompt'
import { CITER_PERSONA, installPersona } from '../src/host/composition.ts'

test('in DSH\'s own prompt registry the persona of a preset stays and Citer\'s follows it', async t => {
  const ctx = new Context()
  t.after(() => ctx.fiber.dispose())
  ctx.provide('sessionProjections', { register: async () => ({ stateOf: () => ({ sections: [], complete: false, needsRebuild: false }) }) } as never)
  await ctx.plugin(SystemPrompt, {} as never)
  const prompt = ctx.systemPrompt
  prompt.section({ name: PERSONA_PREFIX_SECTION, order: prompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX'), text: 'You are a careful researcher.' })
  installPersona(prompt, [{ name: 'board', prompt: 'Draw when it helps.' }])
  const text = renderPrompt(await prompt.assemble())
  const mine = text.indexOf('You are a careful researcher.'), citer = text.indexOf(CITER_PERSONA)
  assert.ok(mine >= 0 && citer > mine, text.slice(0, 400))
  assert.ok(text.indexOf('Draw when it helps.') > citer)
})
