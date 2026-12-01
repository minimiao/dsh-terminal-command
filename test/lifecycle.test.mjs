import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.mjs';
import { RecordStore } from '../host/record-store.js';
import { TerminalRuntime } from '../host/runtime.js';
const call = () => ({ commandId: 'race', rawInput: 'printf ok', attachments: [], signal: new AbortController().signal, agent: { id: 'owner', session: { id: 'owner' } } });
async function setup(t, overrides) {
  const f = await fixture(t); const store = new RecordStore(f.unit); await store.load();
  const runtime = new TerminalRuntime({ store, shellFor: () => f.shell, cwdFor: () => f.root, inject: () => {}, flush: async () => {}, pumpMs: 10, ...overrides });
  t.after(() => runtime.dispose()); return { ...f, store, runtime };
}

test('disposal waits for a pending startup and prevents its later process publication', async t => {
  let enter, release; const entered = new Promise(r => enter = r); const gate = new Promise(r => release = r);
  const f = await setup(t, { cwdFor: async () => { enter(); return gate; } });
  const started = f.runtime.start(call()).catch(e => e);
  await entered; let disposed = false; const disposing = f.runtime.dispose().then(() => { disposed = true; });
  await new Promise(r => setImmediate(r)); const premature = disposed;
  release(f.root); const error = await started; assert.match(error.message, /CANCELLED/); await disposing;
  assert.equal(premature, false);
  assert.equal(f.store.entries().length, 0);
});
test('disposal waits for final result persistence and context flush after process exit', async t => {
  let enter, release; const entered = new Promise(r => enter = r); const gate = new Promise(r => release = r);
  const f = await setup(t, { flush: async () => { enter(); await gate; } });
  await f.runtime.start(call()); await entered;
  assert.equal(f.runtime.snapshot('owner', 'race').status, 'completed');
  let disposed = false; const disposing = f.runtime.dispose().then(() => { disposed = true; });
  await new Promise(r => setImmediate(r)); const premature = disposed;
  release(); await disposing; await f.runtime.finished('owner', 'race');
  assert.equal(premature, false); assert.equal(f.store.get('owner', 'race').contextDelivery, 'delivered');
});
test('stopping an exited process cannot falsely mark it as killed by the user', async t => {
  let enter, release; const entered = new Promise(r => enter = r); const gate = new Promise(r => release = r);
  const f = await setup(t, { shellFor: () => ({ resolve: r => f.shell.resolve(r), execute: async s => {
    const proc = await f.shell.execute(s); const realResult = proc.result.bind(proc);
    return new Proxy(proc, { get: (target, key) => key === 'result' ? async () => { const result = await realResult(); enter(); await gate; return result; } : Reflect.get(target, key) });
  } }) });
  await f.runtime.start(call()); await entered;
  const outcome = f.runtime.stop('owner', 'race'); release();
  assert.equal(outcome, 'already-finished');
  const result = await f.runtime.finished('owner', 'race'); assert.equal(result.status, 'completed'); assert.equal(result.stoppedByUser, false);
});
