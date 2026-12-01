import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.mjs';
import { RecordStore } from '../host/record-store.js';
import { TerminalRuntime } from '../host/runtime.js';

test('completion wakes the Agent immediately with a follow-up turn', async t => {
  const f = await fixture(t); const store = new RecordStore(f.unit); await store.load();
  const injected = []; let followups = 0;
  const agent = { id: 'session-a', session: { id: 'session-a' }, followup: message => { followups++; injected.push(message); } };
  const runtime = new TerminalRuntime({ store, shellFor: () => f.shell, cwdFor: () => f.root, inject: message => injected.push(message), followup: (a, message) => a.followup(message), flush: async () => {} });
  t.after(() => runtime.dispose());
  await runtime.start({ agent, commandId: 'wake-call', rawInput: 'printf wake', attachments: [], signal: new AbortController().signal });
  await runtime.finished(agent.id, 'wake-call');
  assert.equal(followups, 1); assert.equal(injected.length, 1); assert.equal(injected[0].role, 'user');
});

test('follow-up failure is recorded without falsely marking delivery complete', async t => {
  const f = await fixture(t); const store = new RecordStore(f.unit); await store.load();
  const agent = { id: 'session-a', session: { id: 'session-a' }, followup: () => { throw new Error('wake failed'); } };
  const runtime = new TerminalRuntime({ store, shellFor: () => f.shell, cwdFor: () => f.root, inject: () => {}, followup: (a, message) => a.followup(message), flush: async () => {} });
  t.after(() => runtime.dispose());
  await runtime.start({ agent, commandId: 'wake-fail', rawInput: 'printf no-wake', attachments: [], signal: new AbortController().signal });
  const result = await runtime.finished(agent.id, 'wake-fail'); assert.equal(result.contextDelivery, 'failed'); assert.match(result.deliveryError, /wake failed/);
});
