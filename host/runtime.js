import { immutable, recordKey } from './record-store.js';
import { completionMessage, tailText } from './context.js';

const terminal = status => ['completed', 'failed', 'killed', 'interrupted'].includes(status);
const emptyOutput = () => ({ text: '', totalBytes: 0, truncated: false });
const linesOf = text => text ? text.split('\n').length - (text.endsWith('\n') ? 1 : 0) : 0;

/** Private process owner; only its authenticated command handler starts work. */
export class TerminalRuntime {
  #runs = new Map();
  #disposed = false;
  constructor({ store, shellFor, cwdFor, inject, followup, flush, captureBytes = 65536, contextBytes = 16384, pumpMs = 100 }) {
    Object.assign(this, { store, shellFor, cwdFor, inject, followup: followup ?? inject, flush, captureBytes, contextBytes, pumpMs });
    for (const saved of store.entries()) {
      const record = structuredClone(saved);
      if (!terminal(record.status)) {
        record.status = 'interrupted'; record.finishedAt = Date.now(); record.revision++;
        record.contextDelivery = 'unavailable';
        record.error = 'Execution was interrupted by a host restart. The command was not restarted.';
      }
      if (record.contextDelivery === 'pending') { record.contextDelivery = 'unavailable'; record.revision++; }
      this.#runs.set(recordKey(record.sessionId, record.commandId), { record, waiters: new Set(), done: Promise.resolve() });
    }
  }
  async start(invocation) {
    if (this.#disposed) throw new Error('CLOSED');
    if (invocation.signal.aborted) throw new Error('CANCELLED');
    const command = invocation.rawInput.replace(/^\s+/, '');
    if (!command.trim()) throw new Error('EMPTY_COMMAND');
    if (command.includes('\0')) throw new Error('INVALID_COMMAND');
    const key = recordKey(invocation.agent.id, invocation.commandId);
    if (this.#runs.has(key)) throw new Error('DUPLICATE_COMMAND');
    const record = { version: 1, sessionId: invocation.agent.id, commandId: invocation.commandId, command,
      workdir: '', platform: process.platform, status: 'preparing', startedAt: Date.now(), finishedAt: null, revision: 0,
      stdout: emptyOutput(), stderr: emptyOutput(), lines: 0, exitCode: null, signal: null, timedOut: false, stoppedByUser: false, contextDelivery: 'pending' };
    const controller = new AbortController();
    const preparationSignal = AbortSignal.any([invocation.signal, controller.signal]);
    const run = { record, controller, waiters: new Set(), done: undefined, offsets: { stdout: 0, stderr: 0 } };
    run.done = new Promise(resolve => { run.resolveDone = resolve; });
    this.#runs.set(key, run);
    try {
      record.workdir = await this.cwdFor(invocation.agent, preparationSignal);
      if (preparationSignal.aborted || this.#disposed) throw new Error('CANCELLED');
      run.shell = this.shellFor(invocation.agent);
      if (!run.shell) throw new Error('SHELL_UNAVAILABLE');
      await this.store.put(record);
      if (preparationSignal.aborted || this.#disposed) throw new Error('CANCELLED');
    } catch (error) {
      try { await this.store.remove(record.sessionId, record.commandId); }
      finally { this.#runs.delete(key); run.resolveDone(); }
      throw error;
    }
    // Let command admission return without tying process lifetime to the HTTP response.
    run.launch = setImmediate(() => { run.launch = undefined; void this.#execute(run, invocation.agent); });
    return this.#snapshot(run);
  }
  #find(sessionId, commandId) {
    const run = this.#runs.get(recordKey(sessionId, commandId));
    if (!run) throw new Error('NOT_FOUND');
    return run;
  }
  #snapshot(run) { return immutable(structuredClone(run.record)); }
  snapshot(sessionId, commandId) { return this.#snapshot(this.#find(sessionId, commandId)); }
  async finished(sessionId, commandId) { const run = this.#find(sessionId, commandId); await run.done; return this.#snapshot(run); }
  #publish(run) {
    run.record.revision++;
    run.record.lines = linesOf(run.record.stdout.text) + linesOf(run.record.stderr.text);
    for (const waiter of [...run.waiters]) waiter();
  }
  #pump(run) {
    if (!run.process) return;
    let changed = false;
    for (const channel of ['stdout', 'stderr']) {
      const read = run.process.observed[channel].readFrom(run.offsets[channel]);
      const output = run.record[channel];
      if (read.nextOffset !== run.offsets[channel] || read.text || read.lossy) {
        const tail = tailText(output.text + read.text, this.captureBytes);
        output.text = tail.text; output.totalBytes = Math.max(output.totalBytes, read.nextOffset);
        output.truncated ||= Boolean(read.lossy || tail.truncated);
        if (read.spillPath) output.spillPath = read.spillPath;
        run.offsets[channel] = read.nextOffset; changed = true;
      }
    }
    if (changed) this.#publish(run);
  }
  async #execute(run, agent) {
    const record = run.record;
    try {
      const spec = run.shell.resolve({ command: record.command, workdir: record.workdir, onExpiry: 'none', stdoutMaxBytes: this.captureBytes,
        sandboxPolicy: { mode: 'danger-full-access', workspaceRoot: record.workdir, sessionId: record.sessionId }, signal: run.controller.signal });
      run.process = await run.shell.execute(spec);
      if (run.controller.signal.aborted) run.process.kill();
      record.status = run.controller.signal.aborted ? 'stopping' : 'running'; this.#publish(run);
      run.timer = setInterval(() => this.#pump(run), this.pumpMs);
      const result = await run.process.result();
      this.#pump(run);
      record.exitCode = result.exitCode; record.signal = result.signal; record.timedOut = result.timedOut;
      for (const channel of ['stdout', 'stderr']) {
        const output = result[channel], tail = tailText(output.text, this.captureBytes);
        record[channel].text = tail.text; record[channel].truncated ||= Boolean(output.truncated || tail.truncated);
        if (output.spillPath) record[channel].spillPath = output.spillPath;
      }
      record.status = result.aborted || run.controller.signal.aborted || result.signal ? 'killed' : result.exitCode === 0 ? 'completed' : 'failed';
    } catch (error) {
      if (run.process) { run.process.kill(); await run.process.done; this.#pump(run); }
      record.status = run.controller.signal.aborted ? 'killed' : 'failed';
      record.error = error instanceof Error ? error.message : String(error);
    } finally {
      clearInterval(run.timer);
      record.finishedAt = Date.now(); this.#publish(run);
      try {
        await this.store.put(record);
        if (!this.#disposed) {
          this.followup(agent, completionMessage(record, this.contextBytes));
          await this.flush(agent); record.contextDelivery = 'delivered';
        } else record.contextDelivery = 'unavailable';
      } catch (error) {
        record.contextDelivery = 'failed'; record.deliveryError = error instanceof Error ? error.message : String(error);
      }
      this.#publish(run);
      try { await this.store.put(record); } catch (error) { record.persistenceError = String(error); this.#publish(run); }
      run.resolveDone();
    }
  }
  stop(sessionId, commandId, user = true) {
    const run = this.#find(sessionId, commandId);
    if (terminal(run.record.status) || (run.process && run.process.status !== 'running')) return 'already-finished';
    if (run.record.status === 'stopping') return 'requested';
    if (user) run.record.stoppedByUser = true;
    run.controller.abort(user ? 'cancelled by the user' : 'owner disposed');
    run.process?.kill(); run.record.status = 'stopping'; this.#publish(run);
    return 'requested';
  }
  wait(sessionId, commandId, revision, signal, timeoutMs = 25000) {
    const run = this.#find(sessionId, commandId);
    if (signal.aborted) return Promise.reject(new Error('CANCELLED'));
    if (run.record.revision !== revision || (terminal(run.record.status) && run.record.contextDelivery !== 'pending')) return Promise.resolve(this.#snapshot(run));
    return new Promise((resolve, reject) => {
      let timer;
      const cleanup = () => { clearTimeout(timer); run.waiters.delete(done); signal.removeEventListener('abort', abort); };
      const done = () => { cleanup(); resolve(this.#snapshot(run)); };
      const abort = () => { cleanup(); reject(new Error('CANCELLED')); };
      run.waiters.add(done); signal.addEventListener('abort', abort, { once: true }); timer = setTimeout(done, timeoutMs);
    });
  }
  async stopSession(sessionId) {
    const owned = [...this.#runs.values()].filter(r => r.record.sessionId === sessionId);
    for (const r of owned) if (!terminal(r.record.status)) this.stop(sessionId, r.record.commandId, false);
    await Promise.all(owned.map(r => r.done));
  }
  async dispose() {
    this.#disposed = true;
    const runs = [...this.#runs.values()];
    for (const r of runs) if (!terminal(r.record.status)) this.stop(r.record.sessionId, r.record.commandId, false);
    await Promise.all(runs.map(r => r.done));
  }
}
