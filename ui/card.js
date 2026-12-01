import { cardModel } from './model.js';
import { DICTIONARIES, targetLocale } from './locales.js';
import { createStopAction } from './stop-action.js';

/** One application-owned component tree for every execution record. */
export function createTerminalCard(React, localeService, transport, cssText) {
  const h = React.createElement;
  const subscribeLocale = listener => localeService.subscribe(listener);
  const localeSnapshot = () => localeService.getSnapshot();
  return function TerminalCard({ node, sessionId }) {
    const locale = React.useSyncExternalStore(subscribeLocale, localeSnapshot, localeSnapshot);
    const language = targetLocale(locale.active), t = DICTIONARIES[language];
    const [record, setRecord] = React.useState(null);
    const [networkError, setNetworkError] = React.useState(false);
    const [stopPending, setStopPending] = React.useState(false);
    const [stopFailure, setStopFailure] = React.useState(null);
    const [now, setNow] = React.useState(Date.now);
    const outputRef = React.useRef(null), sticky = React.useRef(true), stopRef = React.useRef(null);
    const commandId = node.commandId;
    React.useEffect(() => {
      setRecord(null); setNetworkError(false); setStopPending(false); setStopFailure(null);
      const identity = { sessionId, commandId };
      const action = createStopAction({ identity, transport, onPending: setStopPending, onFailure: setStopFailure });
      stopRef.current = action;
      const release = transport.watch(identity, next => { setRecord(next); setNetworkError(false); }, () => setNetworkError(true));
      return () => { release(); action.dispose(); stopRef.current = null; };
    }, [sessionId, commandId]);
    const active = record ? ['preparing', 'running', 'stopping'].includes(record.status) : false;
    React.useEffect(() => {
      if (!active) return;
      const timer = setInterval(() => setNow(Date.now()), 200);
      return () => clearInterval(timer);
    }, [active]);
    React.useLayoutEffect(() => {
      const element = outputRef.current;
      if (element && sticky.current) element.scrollTop = element.scrollHeight;
    }, [record?.stdout.text, record?.stderr.text]);
    if (!record) {
      const denied = node.outcome?.kind === 'error';
      return h('article', { className: 'tcmd', 'data-tone': denied ? 'danger' : 'neutral', 'aria-busy': !denied },
        h('style', null, cssText), h('div', { className: 'tcmd-eyebrow' }, `${t.group} · ${denied ? t.failed : t.preparing}`),
        h('h3', { className: 'tcmd-title' }, t.title), h('p', { className: 'tcmd-background', role: 'status' }, denied ? t.unavailableRecord : networkError ? t.connectionLost : t.waiting));
    }
    const m = cardModel(record, language, now, stopPending);
    const notice = (text, key) => h('div', { className: 'tcmd-notice', key, role: 'status' }, text);
    return h('article', { className: 'tcmd', 'data-tone': m.tone, 'aria-busy': active || undefined },
      h('style', null, cssText),
      h('header', null, h('div', { className: 'tcmd-eyebrow' }, m.eyebrow), h('h3', { className: 'tcmd-title' }, m.title)),
      h('section', { 'aria-label': m.commandLabel }, h('div', { className: 'tcmd-label' }, m.commandLabel), h('pre', { className: 'tcmd-code' }, h('code', null, m.command))),
      h('div', { className: 'tcmd-divider' }, m.outputLabel),
      h('section', { className: 'tcmd-output', ref: outputRef, 'aria-label': m.outputLabel, onScroll: event => {
        const element = event.currentTarget; sticky.current = element.scrollHeight - element.scrollTop - element.clientHeight < 24;
      } },
        h('pre', { className: 'tcmd-code' }, h('code', null, m.stdout), active ? h('span', { className: 'tcmd-cursor', 'aria-hidden': true }) : null),
        m.stderr ? h('div', { className: 'tcmd-stderr' }, h('div', { className: 'tcmd-label' }, m.stderrLabel), h('pre', { className: 'tcmd-code' }, h('code', null, m.stderr))) : null),
      m.truncated ? h('div', { className: 'tcmd-notice', role: 'note' }, h('strong', null, m.truncationTitle), m.truncationHint,
        ...[record.stdout.spillPath, record.stderr.spillPath].filter(Boolean).map((path, i) => h('div', { key: i, className: 'tcmd-logpath' }, path))) : null,
      networkError ? notice(t.connectionLost, 'network') : null,
      stopFailure ? notice(t.stopFailed, 'stop') : null,
      m.error ? h('pre', { className: 'tcmd-notice' }, m.error) : null,
      m.deliveryFailed ? notice(t.deliveryFailed, 'delivery') : null,
      m.persistenceFailed ? notice(t.persistenceFailed, 'persistence') : null,
      h('footer', { className: 'tcmd-footer' },
        h('span', { className: 'tcmd-badge', role: 'status' }, active ? h('span', { className: 'tcmd-dot', 'aria-hidden': true }) : null, m.badge),
        h('span', { className: 'tcmd-stats' }, m.stats), h('span', { className: 'tcmd-spacer' }),
        m.showStop ? h('button', { type: 'button', className: 'tcmd-stop', disabled: m.stopDisabled, onClick: event => { void stopRef.current?.run(event); } }, m.stopLabel) : null),
      h('p', { className: 'tcmd-background' }, m.background));
  };
}
