import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.mjs';
const modules = await Promise.all(['../host/runtime.js', '../host/record-store.js'].map(path => import(path).catch(error => {
  if (error.code === 'ERR_MODULE_NOT_FOUND') return {};
  throw error;
})));
const [runtimeModule, storeModule] = modules;
async function make(t, options = {}) {
  assert.equal(typeof runtimeModule.TerminalRuntime, 'function', 'process runtime is not implemented');
  assert.equal(typeof storeModule.RecordStore, 'function', 'record store is not implemented');
  const f = await fixture(t); const injections = []; const policies = []; let flushes = 0;
  const store = new storeModule.RecordStore(f.unit); await store.load();
  const runtime = new runtimeModule.TerminalRuntime({ store, shellFor: () => ({ resolve: r => { policies.push(r); return f.shell.resolve(r); }, execute: s => f.shell.execute(s) }), cwdFor: () => f.root,
    inject: (agent, message) => injections.push({ agent, message }), followup: (agent, message) => injections.push({ agent, message, wake: true }), flush: async () => { flushes++; }, captureBytes: 2048, contextBytes: 512, pumpMs: 10, ...options });
  t.after(() => runtime.dispose());
  return { ...f, runtime, store, policies, injections, flushes: () => flushes };
}
const call = (command, id = 'call-a', sessionId = 'session-a') => ({ commandId: id, rawInput: command, attachments: [], signal: new AbortController().signal, agent: { id: sessionId, session: { id: sessionId } } });

test('preserves the exact command and both output channels with one context injection', async t => {
  const f = await make(t); const command = '  printf "你好\\n  tail "; printf "error\\r\\n" >&2; exit 7';
  const started = await f.runtime.start(call(command));
  assert.equal(started.command, 'printf "你好\\n  tail "; printf "error\\r\\n" >&2; exit 7'); assert.equal(started.status, 'preparing');
  const result = await f.runtime.finished('session-a', 'call-a');
  assert.equal(result.command, 'printf "你好\\n  tail "; printf "error\\r\\n" >&2; exit 7'); assert.equal(result.stdout.text, '你好\n  tail '); assert.equal(result.stderr.text, 'error\r\n');
  assert.equal(result.exitCode, 7); assert.equal(result.status, 'failed');
  assert.equal(f.policies[0].sandboxPolicy.mode, 'danger-full-access'); assert.equal(f.policies[0].onExpiry, 'none'); assert.equal(f.policies[0].workdir, f.root);
  assert.equal(f.injections.length, 1); assert.equal(f.injections[0].message.role, 'user'); assert.ok(f.flushes() > 0);
  const framing = f.injections[0].message.content.map(b => b.text).join('\n');
  const normalized = 'printf "你好\\n  tail "; printf "error\\r\\n" >&2; exit 7';
  assert.ok(framing.includes(normalized)); assert.ok(framing.includes('你好\n  tail ')); assert.ok(framing.includes('error\r\n')); assert.ok(framing.includes('exit code: 7'));
});
test('exposes new output before command settlement and does not replay snapshots', async t => {
  const f = await make(t); await f.runtime.start(call('printf "ready\\n"; while :; do sleep 1; done'));
  let snapshot;
  for (let i = 0; i < 15; i++) { snapshot = await f.runtime.wait('session-a', 'call-a', snapshot?.revision ?? -1, new AbortController().signal, 1000); if (snapshot.stdout.text.includes('ready')) break; }
  assert.equal(snapshot.stdout.text, 'ready\n'); assert.equal(snapshot.status, 'running'); assert.equal(f.injections.length, 0);
  assert.throws(() => { snapshot.stdout.text = 'fake'; }, TypeError);
  f.runtime.stop('session-a', 'call-a'); const final = await f.runtime.finished('session-a', 'call-a');
  assert.equal(final.status, 'killed'); assert.equal(final.stoppedByUser, true); assert.equal(final.stdout.text, 'ready\n');
  assert.equal(f.injections.length, 1); assert.ok(f.injections[0].message.content[0].text.includes('Stopped by user: true'));
});
test('duplicate or cross-session ids cannot start twice or stop foreign processes', async t => {
  const f = await make(t); await f.runtime.start(call('while :; do sleep 1; done'));
  await assert.rejects(f.runtime.start(call('echo again')), /DUPLICATE/);
  assert.throws(() => f.runtime.stop('session-b', 'call-a'), /NOT_FOUND/);
  assert.throws(() => f.runtime.snapshot('session-b', 'call-a'), /NOT_FOUND/);
  f.runtime.stop('session-a', 'call-a'); await f.runtime.finished('session-a', 'call-a');
  assert.equal(f.runtime.stop('session-a', 'call-a'), 'already-finished');
});
test('cancelled or blank submissions have no process or persistent record', async t => {
  const f = await make(t); await assert.rejects(f.runtime.start(call(' \n\t')), /EMPTY_COMMAND/);
  const c = call('printf no'); const abort = new AbortController(); abort.abort(); c.signal = abort.signal;
  await assert.rejects(f.runtime.start(c), /CANCELLED/); assert.equal(f.store.entries().length, 0); assert.equal(f.policies.length, 0);
});
test('retained output is bounded and marks loss without breaking Unicode', async t => {
  const f = await make(t); await f.runtime.start(call("i=0; while [ $i -lt 3000 ]; do printf '你'; i=$((i+1)); done"));
  const r = await f.runtime.finished('session-a', 'call-a');
  assert.equal(r.stdout.truncated, true); assert.ok(Buffer.byteLength(r.stdout.text) <= 2048); assert.ok(!r.stdout.text.includes('\uFFFD'));
  assert.ok(r.stdout.totalBytes >= 9000); assert.ok(r.stdout.spillPath); assert.equal(f.injections.length, 1);
  assert.ok(f.injections[0].message.content[0].text.includes('Output truncated: true'));
});
test('restored pending records become interrupted without rerunning any command', async t => {
  const f = await make(t); await f.runtime.start(call('while :; do sleep 1; done'));
  const secondStore = new storeModule.RecordStore(f.unit); await secondStore.load();
  const restored = new runtimeModule.TerminalRuntime({ store: secondStore, shellFor: () => { throw Error('must not spawn'); }, cwdFor: () => f.root, inject: () => { throw Error('must not inject'); }, flush: async () => {} });
  t.after(() => restored.dispose());
  assert.equal(restored.snapshot('session-a', 'call-a').status, 'interrupted');
  assert.equal(restored.snapshot('session-a', 'call-a').contextDelivery, 'unavailable');
  f.runtime.stop('session-a', 'call-a'); await f.runtime.finished('session-a', 'call-a');
  const finalStore = new storeModule.RecordStore(f.unit); await finalStore.load();
  const finalRuntime = new runtimeModule.TerminalRuntime({ store: finalStore }); t.after(() => finalRuntime.dispose());
  assert.equal(finalRuntime.snapshot('session-a', 'call-a').status, 'killed');
});
test('disposal stops live work and keeps the real partial result', async t => {
  const f = await make(t); await f.runtime.start(call('printf started; while :; do sleep 1; done'));
  await f.runtime.dispose(); const r = f.runtime.snapshot('session-a', 'call-a');
  assert.equal(r.status, 'killed'); assert.equal(r.stoppedByUser, false);
});
