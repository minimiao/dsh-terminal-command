import test from 'node:test';
import assert from 'node:assert/strict';
const module = await import('../ui/transport.js').catch(error => { if (error.code === 'ERR_MODULE_NOT_FOUND') return {}; throw error; });
const transport = (...args) => { assert.equal(typeof module.createTransport, 'function', 'transport is not implemented'); return module.createTransport(...args); };
const identity = { sessionId: 'session-a', commandId: 'call-a' };
const record = () => ({ ...identity, version: 1, revision: 2, command: 'echo hi', status: 'completed', contextDelivery: 'delivered', startedAt: 1000, finishedAt: 1200, lines: 1, stdout: { text: 'hi\n', truncated: false, totalBytes: 3 }, stderr: { text: '', truncated: false, totalBytes: 0 }, exitCode: 0 });

test('watch reads captured data from the same-origin mounted route without issuing commands', async () => {
  const received = []; const methods = [];
  const io = transport(async (url, options) => { methods.push(options.method ?? 'GET'); assert.equal(new URL(url).pathname, '/mount/api/terminal-command/state'); assert.equal(new URL(url).searchParams.get('commandId'), 'call-a'); return Response.json(record()); }, 'http://localhost/mount/');
  await new Promise((resolve, reject) => { const release = io.watch(identity, r => { received.push(r); resolve(); }, reject); });
  assert.equal(received[0].stdout.text, 'hi\n'); assert.deepEqual(methods, ['GET']);
});
test('wrong session or command response is rejected rather than rendered', async () => {
  const io = transport(async () => Response.json({ ...record(), sessionId: 'foreign' }), 'http://localhost/');
  await assert.rejects(io.read(identity, -1, new AbortController().signal), /INVALID_RECORD/);
});
test('stop posts only explicit identity and surfaces failure instead of faking a kill', async () => {
  const io = transport(async (url, options) => { assert.equal(new URL(url).pathname, '/api/terminal-command/stop'); assert.equal(options.method, 'POST'); assert.deepEqual(JSON.parse(options.body), identity); return Response.json({ outcome: 'requested' }); }, 'http://localhost/');
  assert.equal(await io.stop(identity, new AbortController().signal), 'requested');
  const failed = transport(async () => Response.json({ code: 'NOT_FOUND' }, { status: 404 }), 'http://localhost/');
  await assert.rejects(failed.stop(identity, new AbortController().signal), /NOT_FOUND/);
});
test('releasing a live observer aborts its request without stopping the process', async () => {
  let entered; const ready = new Promise(resolve => entered = resolve); let aborted = false;
  const io = transport((_url, options) => new Promise((_resolve, reject) => { assert.equal(options.method ?? 'GET', 'GET'); options.signal.addEventListener('abort', () => { aborted = true; reject(new Error('aborted')); }); entered(); }), 'http://localhost/');
  const release = io.watch(identity, () => assert.fail('unexpected snapshot'), () => assert.fail('unexpected error'));
  await ready; release(); await new Promise(resolve => setImmediate(resolve)); assert.equal(aborted, true);
});
