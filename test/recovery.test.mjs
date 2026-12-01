import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.mjs';
import { RecordStore } from '../host/record-store.js';
import { TerminalRuntime } from '../host/runtime.js';
const call = (signal = new AbortController().signal) => ({ commandId: 'restore', rawInput: 'printf result', attachments: [], signal, agent: { id: 'owner', session: { id: 'owner' } } });
async function setup(t) {
  const f = await fixture(t); const store = new RecordStore(f.unit); await store.load();
  const runtime = new TerminalRuntime({ store, shellFor: () => f.shell, cwdFor: () => f.root, inject: () => {}, flush: async () => {} });
  t.after(() => runtime.dispose()); return { ...f, store, runtime };
}
test('a restored terminal record with uncertain delivery stops waiting without duplicate injection', async t => {
  const f = await setup(t); await f.runtime.start(call());
  const complete = await f.runtime.finished('owner', 'restore'); await f.store.put({ ...complete, contextDelivery: 'pending' });
  let injected = false; const restored = new TerminalRuntime({ store: f.store, inject: () => { injected = true; } });
  t.after(() => restored.dispose());
  assert.equal(restored.snapshot('owner', 'restore').status, 'completed');
  assert.equal(restored.snapshot('owner', 'restore').contextDelivery, 'unavailable'); assert.equal(injected, false);
});
test('cancellation during durable start removes the record before any process can start', async t => {
  const f = await setup(t); const originalPut = f.store.put.bind(f.store); let entered, release;
  const ready = new Promise(r => entered = r); const hold = new Promise(r => release = r);
  f.store.put = async record => { await originalPut(record); entered(); await hold; };
  const controller = new AbortController(); const starting = f.runtime.start(call(controller.signal)).catch(e => e);
  await ready; controller.abort(); release(); const error = await starting; assert.match(error.message, /CANCELLED/);
  assert.equal(f.store.entries().length, 0);
});
