import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.mjs';
import { RecordStore } from '../host/record-store.js';
import { TerminalRuntime } from '../host/runtime.js';

test('real Agent.inject commits the command result to the inbox without waking a model turn', async t => {
  const f = await fixture(t);
  const names = ['@deepseek-ai/dsh-system-prompt', '@deepseek-ai/dsh-session-projection', '@deepseek-ai/dsh-session', '@deepseek-ai/dsh-agent', '@deepseek-ai/dsh-llm', '@deepseek-ai/dsh-tools', '@deepseek-ai/dsh-agent-loop'];
  const fibers = [];
  for (const name of names) { const module = await f.load(name); const fiber = f.ctx.plugin(module.default); await fiber; fibers.push(fiber); }
  t.after(async () => { for (const fiber of fibers.reverse()) await fiber.dispose(); });
  const agent = await f.ctx.agentLoop.create('inbox-check', { provider: 'test', model: 'test' }, { cwd: f.root });
  const store = new RecordStore(f.unit); await store.load();
  const runtime = new TerminalRuntime({ store, shellFor: () => f.shell, cwdFor: () => f.root, inject: (a, message) => a.inject(message), followup: (a, message) => a.followup(message), flush: async () => {} });
  t.after(() => runtime.dispose());
  await runtime.start({ agent, commandId: 'inbox-call', rawInput: 'printf "inbox-output\\n"', attachments: [], signal: new AbortController().signal });
  await runtime.finished(agent.id, 'inbox-call');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(agent.status, 'idle');
  const events = agent.session.snapshotEvents();
  assert.equal(events.filter(e => e.type === 'turn/start').length, 1);
  const writes = events.filter(e => e.type === 'agent/inbox/spliced'); assert.ok(writes.length >= 1);
  assert.ok(writes.some(write => JSON.stringify(write.data).includes('inbox-output')));
  assert.ok(writes.some(write => JSON.stringify(write.data).includes('terminal-command')));
});
