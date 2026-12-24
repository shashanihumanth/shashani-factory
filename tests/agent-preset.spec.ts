import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import type { PresetDefinition } from '@deepseek-ai/dsh-agent-preset-registry'
import { apply } from '../src/agent-preset.ts'

/** Runs the plugin against a dsh that has the given loader rows. */
async function register(rows: { id: string, config?: unknown }[]) {
  const registered: PresetDefinition[] = []
  const dispose = async () => {}
  const ctx = {
    loader: { entries: () => rows.map(options => ({ options })) },
    agentPresets: { register: async (definition: PresetDefinition) => { registered.push(definition); return dispose } },
  } as unknown as Context
  const effects: unknown[] = []
  for await (const effect of apply(ctx)) effects.push(effect)
  assert.deepEqual(effects, [dispose])
  return registered[0]!
}

test('has every Standard plugin, expressions and groups included, without sharing them', async () => {
  const plugins = [
    { id: 'tool-bash', name: 'bash', disabled: { __jsExpr: 'process.platform === "win32"' } },
    { id: 'planning', name: 'cordis:group', group: true, isolate: { planMode: true }, config: [{ id: 'plan-mode', name: 'plan' }] },
  ]
  const preset = await register([
    { id: 'preset-chat', config: { id: 'chat', plugins: [] } },
    { id: 'preset-standard', config: { id: 'standard', order: 1, plugins } },
  ])
  assert.equal(preset.id, 'factory')
  assert.equal(preset.name, 'Factory')
  assert.deepEqual(preset.plugins.slice(0, plugins.length), plugins)
  assert.notEqual(preset.plugins[1], plugins[1])
})

test('every plugin added to Standard is loadable', async () => {
  const added = (await register([{ id: 'preset-standard', config: { id: 'standard', plugins: [] } }])).plugins as { name: string }[]
  assert.ok(added.length > 0)
  for (const row of added) assert.equal(typeof (await import(row.name)).apply, 'function')
})

test('fails loudly when dsh has no Standard preset', async () => {
  await assert.rejects(register([{ id: 'preset-chat', config: { id: 'chat', plugins: [] } }]), /preset-standard/)
})
