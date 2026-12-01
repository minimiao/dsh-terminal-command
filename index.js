import { RecordStore } from './host/record-store.js';
import { TerminalRuntime } from './host/runtime.js';
import { SYSTEM_PROMPT } from './host/context.js';
import { mountRoutes } from './host/routes.js';

export const name = 'terminal-command';
export const inject = ['commands', 'shell', 'agents', 'workingDirectory', 'sessions', 'systemPrompt', 'connection', 'storage'];

/** Mount the manual command channel, owned output records, and fixed Client data. */
export async function apply(ctx, config = {}) {
  const captureBytes = config.captureBytes ?? 65536, contextBytes = config.contextBytes ?? 16384;
  for (const value of [captureBytes, contextBytes]) if (!Number.isSafeInteger(value) || value < 256 || value > 1048576) throw new Error('INVALID_OUTPUT_LIMIT');
  const backend = ctx.storage.backend.get('json');
  if (!backend?.kv) throw new Error('STORAGE_UNAVAILABLE');
  const unit = await backend.kv.open({ name: 'terminal_command', version: 1, tables: ['runs'], hasGlobal: false, layout: 'per-record' });
  const store = new RecordStore(unit);
  try { await store.load(); } catch (error) { await unit.close(); throw error; }
  const runtime = new TerminalRuntime({ store, captureBytes, contextBytes,
    shellFor: agent => agent.ctx.get('shell'),
    cwdFor: (agent, signal) => ctx.workingDirectory.ensure(agent, signal),
    inject: (agent, message) => agent.inject(message),
    followup: (agent, message) => agent.followup(message),
    flush: async agent => { const ok = await ctx.sessions.flush(agent.session); if (ok === false) throw new Error('SESSION_NOT_DURABLE'); },
  });
  ctx.effect(() => async () => { await runtime.dispose(); await store.close(); }, 'terminal-command: process and storage ownership');
  ctx.effect(() => mountRoutes(ctx.connection, runtime), 'terminal-command: browser routes');
  ctx.commands.register({ name: 'sh', description: 'Run a user-submitted terminal command with full host access', input: { hint: '<command>' },
    async handler(invocation) {
      if (ctx.agents.get(invocation.agent.id) !== invocation.agent) throw new Error('AGENT_NOT_ACTIVE');
      const record = await runtime.start(invocation);
      return { kind: 'success', text: JSON.stringify({ commandId: record.commandId }) };
    },
  });
  const promptOwners = new Map();
  function mountPrompt(agent) {
    if (promptOwners.has(agent) || !agent.ctx.get('shell')) return;
    const dispose = agent.ctx.effect(() => agent.ctx.systemPrompt.section({ name: 'terminal-command', order: 850, text: SYSTEM_PROMPT }), 'terminal-command: prompt');
    promptOwners.set(agent, dispose);
  }
  ctx.effect(() => () => { for (const dispose of promptOwners.values()) dispose(); promptOwners.clear(); }, 'terminal-command: prompt scopes');
  ctx.on('agent/created', ({ agent }) => { mountPrompt(agent); });
  ctx.on('agent/disposed', ({ agent }) => {
    promptOwners.get(agent)?.(); promptOwners.delete(agent);
    void runtime.stopSession(agent.id).catch(error => ctx.logger.warn(String(error)));
  });
  for (const agent of ctx.agents.list()) mountPrompt(agent);
}
