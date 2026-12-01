function identity(sessionId, commandId) {
  if (typeof sessionId !== 'string' || !sessionId || sessionId.length > 512 || typeof commandId !== 'string' || !commandId || commandId.length > 512) throw new Error('INVALID_ID');
}
const fail = error => Response.json({ code: String(error.message ?? error).split(':')[0] }, { status: String(error.message ?? error).startsWith('NOT_FOUND') ? 404 : String(error.message ?? error).startsWith('USER_REQUEST_REQUIRED') ? 403 : 400 });

/** Host routes; Connection authentication and session ownership remain authoritative. */
export function mountRoutes(connection, runtime) {
  const disposers = [];
  disposers.push(connection.fetch.register({ path: '/api/terminal-command/state', methods: ['GET'], requestBody: 'buffered',
    async fetch(request) {
      try {
        const params = new URL(request.url).searchParams;
        const sessionId = params.get('sessionId'), commandId = params.get('commandId'); identity(sessionId, commandId);
        const revision = Number(params.get('revision') ?? -1);
        if (!Number.isSafeInteger(revision) || revision < -1) throw new Error('INVALID_REVISION');
        const state = await runtime.wait(sessionId, commandId, revision, request.signal);
        return Response.json(state, { headers: { 'cache-control': 'no-store' } });
      } catch (error) { return fail(error); }
    },
  }));
  disposers.push(connection.fetch.register({ path: '/api/terminal-command/stop', methods: ['POST'], requestBody: 'buffered',
    async fetch(request) {
      try {
        if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') throw new Error('INVALID_CONTENT_TYPE');
        const body = await request.json();
        if (!body || Object.keys(body).sort().join(',') !== 'commandId,sessionId') throw new Error('INVALID_REQUEST');
        identity(body.sessionId, body.commandId);
        return Response.json({ outcome: runtime.stop(body.sessionId, body.commandId) }, { headers: { 'cache-control': 'no-store' } });
      } catch (error) { return fail(error); }
    },
  }));
  return async () => { for (const dispose of disposers.reverse()) await dispose(); };
}
