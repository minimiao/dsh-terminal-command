import { createHash } from 'node:crypto';

export function recordKey(sessionId, commandId) {
  if (typeof sessionId !== 'string' || !sessionId || typeof commandId !== 'string' || !commandId) throw new Error('INVALID_ID');
  return createHash('sha256').update(JSON.stringify([sessionId, commandId])).digest('hex');
}
export function immutable(value) {
  if (value && typeof value === 'object') {
    for (const item of Object.values(value)) immutable(item);
    Object.freeze(value);
  }
  return value;
}
function validate(record) {
  if (!record || record.version !== 1 || typeof record.sessionId !== 'string' || typeof record.commandId !== 'string' || typeof record.command !== 'string'
      || !['preparing', 'running', 'stopping', 'completed', 'failed', 'killed', 'interrupted'].includes(record.status)
      || !Number.isSafeInteger(record.revision) || !Number.isFinite(record.startedAt)
      || typeof record.stdout?.text !== 'string' || typeof record.stderr?.text !== 'string') throw new Error('INVALID_RECORD');
}
/** Durable, namespaced records with detached immutable reads. */
export class RecordStore {
  #records = new Map();
  #writes = Promise.resolve();
  constructor(unit) { this.unit = unit; }
  async load() {
    const state = await this.unit.loadAll();
    for (const [key, record] of Object.entries(state.tables.runs ?? {})) {
      validate(record);
      if (key !== recordKey(record.sessionId, record.commandId)) throw new Error('INVALID_RECORD_KEY');
      this.#records.set(key, immutable(structuredClone(record)));
    }
  }
  entries() { return [...this.#records.values()]; }
  get(sessionId, commandId) { return this.#records.get(recordKey(sessionId, commandId)); }
  async put(record) {
    validate(record); const copy = immutable(structuredClone(record)); const key = recordKey(record.sessionId, record.commandId);
    const write = this.#writes.then(() => this.unit.putRecord('runs', key, copy));
    this.#writes = write.catch(() => {});
    await write; this.#records.set(key, copy);
  }
  async remove(sessionId, commandId) {
    const key = recordKey(sessionId, commandId);
    const write = this.#writes.then(() => this.unit.deleteRecord('runs', key));
    this.#writes = write.catch(() => {});
    await write; this.#records.delete(key);
  }
  async close() { await this.#writes; await this.unit.close(); }
}
