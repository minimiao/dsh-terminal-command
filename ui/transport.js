function pause(ms, signal) {
  return new Promise(resolve => {
    const done = () => { clearTimeout(timer); signal.removeEventListener('abort', done); resolve(); };
    const timer = setTimeout(done, ms); signal.addEventListener('abort', done, { once: true });
    if (signal.aborted) done();
  });
}
/** Browser-only transport. Observation and stopping never submit model input. */
export function createTransport(fetcher, baseURI) {
  const url = path => new URL(`api/terminal-command/${path}`, baseURI);
  async function decode(response) {
    const body = await response.json();
    if (!response.ok) throw new Error(body.code ?? 'REQUEST_FAILED');
    return body;
  }
  async function read(identity, revision, signal) {
    const target = url('state');
    for (const [key, value] of Object.entries({ ...identity, revision })) target.searchParams.set(key, String(value));
    const record = await decode(await fetcher(target.href, { method: 'GET', credentials: 'same-origin', cache: 'no-store', signal }));
    if (record.sessionId !== identity.sessionId || record.commandId !== identity.commandId || record.version !== 1 || !Number.isSafeInteger(record.revision)
        || typeof record.command !== 'string' || typeof record.stdout?.text !== 'string' || typeof record.stderr?.text !== 'string') throw new Error('INVALID_RECORD');
    return record;
  }
  async function stop(identity, signal) {
    const result = await decode(await fetcher(url('stop').href, { method: 'POST', credentials: 'same-origin', cache: 'no-store', signal,
      headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: identity.sessionId, commandId: identity.commandId }) }));
    if (!['requested', 'already-finished'].includes(result.outcome)) throw new Error('INVALID_RESULT');
    return result.outcome;
  }
  function watch(identity, receive, error) {
    const controller = new AbortController(); let revision = -1;
    void (async () => {
      while (!controller.signal.aborted) {
        try {
          const record = await read(identity, revision, controller.signal);
          if (controller.signal.aborted) return;
          revision = record.revision; receive(record);
          if (['completed', 'failed', 'killed', 'interrupted'].includes(record.status) && record.contextDelivery !== 'pending') return;
        } catch (failure) {
          if (controller.signal.aborted) return;
          error(failure); await pause(500, controller.signal);
        }
      }
    })();
    return () => controller.abort();
  }
  return Object.freeze({ read, stop, watch });
}
