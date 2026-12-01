import { DICTIONARIES, targetLocale } from './locales.js';

export function cardModel(record, locale, now = Date.now(), stopPending = false) {
  const language = targetLocale(locale), t = DICTIONARIES[language];
  const status = record.status ?? 'preparing';
  const active = ['preparing', 'running', 'stopping'].includes(status);
  const stopping = stopPending || status === 'stopping';
  const ms = Math.max(0, (record.finishedAt ?? now) - record.startedAt);
  const elapsed = `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${Math.floor(ms / 100) % 10}`;
  const statusLabel = t[status] ?? t.interrupted;
  return {
    locale: language, title: t.title, eyebrow: `${t.group} · ${statusLabel}`, commandLabel: t.command, outputLabel: t.output, stderrLabel: t.stderr,
    command: record.command ?? '', stdout: record.stdout?.text ?? '', stderr: record.stderr?.text ?? '',
    badge: active ? statusLabel : ['completed', 'failed'].includes(status) && record.exitCode !== null && record.exitCode !== undefined ? `exit ${record.exitCode}` : statusLabel,
    tone: active ? 'neutral' : status === 'completed' ? 'success' : 'danger', active,
    elapsed, stats: record.stoppedByUser && !active ? `${t.stoppedByUser} · ${elapsed}` : `${record.lines ?? 0} ${t.lines} · ${elapsed}`,
    showStop: active, stopLabel: stopping ? t.stopPending : t.stop, stopDisabled: stopping,
    truncated: Boolean(record.stdout?.truncated || record.stderr?.truncated), truncationTitle: t.truncated, truncationHint: t.truncateHint,
    background: record.contextDelivery === 'delivered' ? t.delivered : record.contextDelivery === 'unavailable' ? t.unavailable : t.pending,
    deliveryFailed: record.contextDelivery === 'failed', error: record.error, persistenceFailed: Boolean(record.persistenceError),
  };
}
