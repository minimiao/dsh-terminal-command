/** A native browser click directly controls the Host process. */
export function createStopAction({ identity, transport, onPending, onFailure }) {
  const controller = new AbortController(); let busy = false;
  return Object.freeze({
    async run(event) {
      if (busy || controller.signal.aborted) return;
      busy = true; onPending(true); onFailure(null);
      try { await transport.stop(identity, controller.signal); }
      catch {
        if (!controller.signal.aborted) { busy = false; onPending(false); onFailure('STOP_FAILED'); }
      }
    },
    dispose() { controller.abort(); },
  });
}
