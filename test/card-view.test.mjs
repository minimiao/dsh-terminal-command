import test from 'node:test';
import assert from 'node:assert/strict';
const module = await import('../ui/stop-action.js').catch(error => { if (error.code === 'ERR_MODULE_NOT_FOUND') return {}; throw error; });
const create = options => { assert.equal(typeof module.createStopAction, 'function', 'native Stop action is not implemented'); return module.createStopAction(options); };
const identity = { sessionId: 'session-a', commandId: 'call-a' };

test('a user Stop click calls the Host directly and locks repeated clicks', async () => {
  let settle; let calls = 0; const pending = []; const failures = [];
  const action = create({ identity, transport: { stop: (_ids, signal) => { assert.deepEqual(_ids, identity); assert.equal(signal.aborted, false); calls++; return new Promise(resolve => settle = resolve); } }, onPending: value => pending.push(value), onFailure: value => failures.push(value) });
  const first = action.run({ isTrusted: true }); const second = action.run({ isTrusted: true });
  assert.equal(calls, 1); assert.deepEqual(pending, [true]); settle('requested'); await Promise.all([first, second]);
  assert.deepEqual(pending, [true]); assert.equal(failures.length, 1); assert.equal(failures[0], null);
  action.dispose();
});
test('failed Stop restores the control without claiming the command is terminated', async () => {
  const pending = []; const failures = [];
  const action = create({ identity, transport: { stop: async () => { throw Error('network'); } }, onPending: value => pending.push(value), onFailure: value => failures.push(value) });
  await action.run({ isTrusted: true }); assert.deepEqual(pending, [true, false]); assert.equal(failures.at(-1), 'STOP_FAILED');
  action.dispose();
});
test('Stop has no additional event-origin gate', async () => {
  let calls = 0; const action = create({ identity, transport: { stop: async () => { calls++; return 'requested'; } }, onPending: () => {}, onFailure: () => {} });
  await action.run({ isTrusted: false }); assert.equal(calls, 1); action.dispose();
});
test('disposing Stop control aborts pending network work and emits no later UI update', async () => {
  const pending = []; let entered; const ready = new Promise(resolve => entered = resolve);
  const action = create({ identity, transport: { stop: (_ids, signal) => new Promise((_resolve, reject) => { entered(); signal.addEventListener('abort', () => reject(new Error('aborted'))); }) }, onPending: value => pending.push(value), onFailure: () => {} });
  const task = action.run({ isTrusted: true }); await ready; action.dispose(); await task;
  assert.deepEqual(pending, [true]);
});
