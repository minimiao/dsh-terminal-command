import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.mjs';
import { RecordStore } from '../host/record-store.js';
import { TerminalRuntime } from '../host/runtime.js';

function call(rawInput, id = 'trim-call') {
  return { commandId: id, rawInput, attachments: [], signal: new AbortController().signal, agent: { id: 'session-a', session: { id: 'session-a' } } };
}
test('removes the slash command separator whitespace before spawning while preserving command internals', async t => {
  const f = await fixture(t); const store = new RecordStore(f.unit); await store.load();
  const runtime = new TerminalRuntime({ store, shellFor: () => f.shell, cwdFor: () => f.root, inject: () => {}, flush: async () => {} }); t.after(() => runtime.dispose());
  const result = await runtime.start(call('  printf "leading-ok\\n"  ')); assert.equal(result.command, 'printf "leading-ok\\n"  ');
  const final = await runtime.finished('session-a', 'trim-call'); assert.equal(final.stdout.text, 'leading-ok\n');
});
