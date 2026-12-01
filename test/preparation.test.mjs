import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.mjs';
import { RecordStore } from '../host/record-store.js';
import { TerminalRuntime } from '../host/runtime.js';

test('owner disposal cancels the working-directory preparation through its actual signal', async t => {
  const f = await fixture(t); const store = new RecordStore(f.unit); await store.load();
  let enter, fail, observed; const entered = new Promise(resolve => enter = resolve);
  const runtime = new TerminalRuntime({ store, shellFor: () => f.shell, cwdFor: (_agent, signal) => new Promise((_resolve, reject) => {
    observed = signal; fail = () => reject(new Error('CANCELLED')); signal.addEventListener('abort', fail, { once: true }); enter();
  }), inject: () => {}, flush: async () => {} });
  t.after(() => runtime.dispose());
  const started = runtime.start({ agent: { id: 'owner' }, commandId: 'prepare', rawInput: 'printf bad', signal: new AbortController().signal }).catch(e => e);
  await entered; const disposing = runtime.dispose(); await new Promise(r => setImmediate(r));
  const aborted = observed.aborted;
  if (!aborted) fail();
  await started; await disposing; assert.equal(aborted, true); assert.equal(store.entries().length, 0);
});
