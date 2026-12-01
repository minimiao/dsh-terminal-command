import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.mjs';
const entry = await import('../index.js').catch(error => { if (error.code === 'ERR_MODULE_NOT_FOUND') return {}; throw error; });
async function mount(t) {
  assert.equal(typeof entry.apply, 'function', 'bundle entry is not implemented');
  const f = await fixture(t);
  const [{ CommandRuntime }, { SystemPrompt }, { Session }] = await Promise.all([f.load('@deepseek-ai/dsh-commands'), f.load('@deepseek-ai/dsh-system-prompt'), f.load('@deepseek-ai/dsh-session')]);
  const commands = f.ctx.plugin(CommandRuntime); await commands;
  const prompts = f.ctx.plugin(SystemPrompt); await prompts;
  t.after(async () => { await commands.dispose(); await prompts.dispose(); });
  const session = Session.create('session-a'); const messages = []; const routes = new Map();
  const peer = { principal: { kind: 'owner' }, id: 'owner', signal: new AbortController().signal };
  const agent = { id: 'session-a', ctx: f.ctx, session, inject: message => { messages.push(message); session.append('user/message', message, { surfaceOp: 'append' }); }, followup: message => { messages.push(message); session.append('user/message', message, { surfaceOp: 'append' }); } };
  f.ctx.provide('agents', { get: id => id === agent.id ? agent : undefined, list: () => [agent], currentInitiator: () => undefined });
  f.ctx.provide('workingDirectory', { ensure: () => Promise.resolve(f.root) });
  f.ctx.provide('sessions', { flush: () => Promise.resolve(true) });
  f.ctx.provide('storage', { backend: { get: name => { assert.equal(name, 'json'); return f.backend; } } });
  f.ctx.provide('connection', { browserPeer: peer, admit: req => req.headers.cookie === 'accepted' ? { peer } : { rejection: 401 }, fetch: { register: route => { routes.set(route.path, route); return async () => routes.delete(route.path); } } });
  const bundle = f.ctx.plugin(entry); await bundle;
  t.after(() => bundle.dispose());
  const browser = (url, next) => f.ctx.waterfall('connection/request', { url, method: 'POST', headers: { cookie: 'accepted', 'sec-fetch-site': 'same-origin' } }, {}, next);
  const state = async id => {
    const response = await routes.get('/api/terminal-command/state').fetch(new Request(`http://localhost/api/terminal-command/state?sessionId=session-a&commandId=${encodeURIComponent(id)}&revision=-1`));
    assert.equal(response.status, 200); return response.json();
  };
  return { ...f, agent, messages, routes, browser, state };
}

test('command execution does not require a plugin-specific browser request grant', async t => {
  const f = await mount(t);
  const executed = await f.ctx.commands.execute(f.agent, '/sh printf accepted', [], new AbortController().signal);
  assert.equal(executed.result.kind, 'success');
  let record = await f.state(executed.commandId);
  for (let i = 0; i < 20 && record.contextDelivery === 'pending'; i++) {
    const response = await f.routes.get('/api/terminal-command/state').fetch(new Request(`http://localhost/api/terminal-command/state?sessionId=session-a&commandId=${encodeURIComponent(executed.commandId)}&revision=${record.revision}`));
    record = await response.json();
  }
  assert.equal(record.stdout.text, 'accepted'); assert.equal(record.exitCode, 0);
  assert.equal(f.messages.length, 1);
});
test('real command lifecycle drives a fixed record and one model-visible result', async t => {
  const f = await mount(t);
  const executed = await f.browser('/api/commands/execute', () => f.ctx.commands.execute(f.agent, '/sh printf "origin\\n"; exit 3', [], new AbortController().signal));
  assert.equal(executed.result.kind, 'success');
  let record;
  for (let i = 0; i < 20; i++) {
    record = await f.state(executed.commandId);
    if (record.contextDelivery === 'delivered') break;
    const response = await f.routes.get('/api/terminal-command/state').fetch(new Request(`http://localhost/api/terminal-command/state?sessionId=session-a&commandId=${encodeURIComponent(executed.commandId)}&revision=${record.revision}`));
    record = await response.json(); if (record.contextDelivery === 'delivered') break;
  }
  assert.equal(record.stdout.text, 'origin\n'); assert.equal(record.exitCode, 3); assert.equal(record.status, 'failed');
  assert.equal(f.messages.length, 1); assert.ok(f.agent.session.deriveMessages().some(m => m.content.some(b => b.text === 'origin\n')));
  const types = f.agent.session.snapshotEvents().map(e => e.type);
  assert.equal(types.filter(type => type === 'command/run').length, 1); assert.equal(types.filter(type => type === 'command/done').length, 1);
  assert.ok(types.every(type => ['command/run', 'command/done', 'user/message'].includes(type)));
});
test('stop uses the Connection-authenticated route without a plugin-specific grant', async t => {
  const f = await mount(t);
  const executed = await f.browser('/api/commands/execute', () => f.ctx.commands.execute(f.agent, '/sh while :; do sleep 1; done', [], new AbortController().signal));
  const route = f.routes.get('/api/terminal-command/stop');
  const request = () => new Request('http://localhost/api/terminal-command/stop', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: 'session-a', commandId: executed.commandId }) });
  const response = await route.fetch(request());
  assert.equal(response.status, 200); assert.equal((await response.json()).outcome, 'requested');
  let record = await f.state(executed.commandId);
  for (let i = 0; i < 20 && record.contextDelivery !== 'delivered'; i++) {
    const response = await f.routes.get('/api/terminal-command/state').fetch(new Request(`http://localhost/api/terminal-command/state?sessionId=session-a&commandId=${encodeURIComponent(executed.commandId)}&revision=${record.revision}`));
    record = await response.json();
  }
  assert.equal(record.status, 'killed'); assert.equal(record.stoppedByUser, true);
  assert.equal(f.messages.length, 1); assert.equal(f.agent.session.snapshotEvents().filter(e => e.type === 'command/run').length, 1);
});
test('prompt assembly knows manual full access without granting a model execution tool', async t => {
  const f = await mount(t); const assembly = await f.ctx.systemPrompt.assemble();
  const section = assembly.sections.find(s => s.name === 'terminal-command'); assert.ok(section);
  assert.ok(section.text.includes('without an additional sandbox')); assert.ok(section.text.includes('No agent execution tool'));
  assert.ok(!/[\u3400-\u9fff]/.test(section.text));
});
