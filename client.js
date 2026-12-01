window.__ModuleLoader__.load({
  id: 'dsh-terminal-command',
  factory(require) {
    const React = require('react');
const DICTIONARIES = Object.freeze({
  en: Object.freeze({ title: 'Terminal command', group: 'Command run', command: 'Command', output: 'Output', stderr: 'Standard error', preparing: 'Preparing', running: 'Running', stopping: 'Stopping', completed: 'Completed', failed: 'Failed', killed: 'Killed', interrupted: 'Interrupted', stop: 'Stop', stopPending: 'Stopping…', lines: 'lines', stoppedByUser: 'Stopped by user', truncated: 'Output truncated', truncateHint: 'Only the captured tail is shown. Full captured output is available from the retained log while it exists.', pending: 'Triggered manually by the user and run on the host with full access; output will be returned to the conversation on completion.', delivered: 'Triggered manually by the user and run on the host with full access; output has been returned to the conversation.', unavailable: 'Triggered manually by the user and run on the host with full access; conversation delivery is unavailable.', deliveryFailed: 'Output could not be returned to the conversation.', persistenceFailed: 'The execution record could not be saved.', connectionLost: 'Connection interrupted. Reconnecting…', stopFailed: 'The stop request failed. The command may still be running.', waiting: 'Waiting for output…', unavailableRecord: 'The execution record is unavailable.', exitUnavailable: 'Exit status unavailable' }),
  zh: Object.freeze({ title: '终端命令', group: '命令执行', command: '命令', output: '输出', stderr: '标准错误', preparing: '准备中', running: '执行中', stopping: '终止中', completed: '已完成', failed: '失败', killed: '已终止', interrupted: '已中断', stop: '终止', stopPending: '终止中…', lines: '行', stoppedByUser: '由用户终止', truncated: '输出截断', truncateHint: '仅展示已捕获的尾部输出。保留的完整日志仍存在时，可读取全部已捕获内容。', pending: '由用户手动触发，以完整权限在本机执行；结束后输出将回传至对话。', delivered: '由用户手动触发，以完整权限在本机执行；输出已回传至对话。', unavailable: '由用户手动触发，以完整权限在本机执行；当前无法回传至对话。', deliveryFailed: '输出回传至对话失败。', persistenceFailed: '执行记录保存失败。', connectionLost: '连接中断，正在重连…', stopFailed: '终止请求失败，命令可能仍在运行。', waiting: '等待输出…', unavailableRecord: '执行记录不可用。', exitUnavailable: '退出状态不可用' }),
  ja: Object.freeze({ title: 'ターミナルコマンド', group: 'コマンド実行', command: 'コマンド', output: '出力', stderr: '標準エラー', preparing: '準備中', running: '実行中', stopping: '停止中', completed: '完了', failed: '失敗', killed: '停止済み', interrupted: '中断', stop: '停止', stopPending: '停止中…', lines: '行', stoppedByUser: 'ユーザーが停止', truncated: '出力を切り詰めました', truncateHint: '取得した末尾の出力のみを表示します。保存されたログが存在する間は、取得した全出力を読み取れます。', pending: 'ユーザーが手動で開始し、ホスト上で完全なアクセス権で実行します。完了後、出力を会話へ返します。', delivered: 'ユーザーが手動で開始し、ホスト上で完全なアクセス権で実行しました。出力は会話に返されました。', unavailable: 'ユーザーが手動で開始し、ホスト上で完全なアクセス権で実行しました。会話への転送は利用できません。', deliveryFailed: '出力を会話に返せませんでした。', persistenceFailed: '実行記録を保存できませんでした。', connectionLost: '接続が中断されました。再接続中…', stopFailed: '停止要求に失敗しました。コマンドはまだ実行中の可能性があります。', waiting: '出力を待っています…', unavailableRecord: '実行記録を利用できません。', exitUnavailable: '終了状態を取得できません' }),
  fr: Object.freeze({ title: 'Commande de terminal', group: 'Exécution', command: 'Commande', output: 'Sortie', stderr: 'Erreur standard', preparing: 'Préparation', running: 'En cours', stopping: 'Arrêt en cours', completed: 'Terminée', failed: 'Échec', killed: 'Arrêtée', interrupted: 'Interrompue', stop: 'Arrêter', stopPending: 'Arrêt en cours…', lines: 'lignes', stoppedByUser: 'Arrêtée par l’utilisateur', truncated: 'Sortie tronquée', truncateHint: 'Seule la fin de la sortie capturée est affichée. Le journal conservé permet de lire toute la sortie capturée tant qu’il existe.', pending: 'Déclenchée manuellement par l’utilisateur et exécutée sur l’hôte avec un accès complet ; la sortie sera ajoutée à la conversation à la fin.', delivered: 'Déclenchée manuellement par l’utilisateur et exécutée sur l’hôte avec un accès complet ; la sortie a été ajoutée à la conversation.', unavailable: 'Déclenchée manuellement par l’utilisateur et exécutée sur l’hôte avec un accès complet ; le transfert vers la conversation est indisponible.', deliveryFailed: 'La sortie n’a pas pu être ajoutée à la conversation.', persistenceFailed: 'Le résultat n’a pas pu être enregistré.', connectionLost: 'Connexion interrompue. Reconnexion…', stopFailed: 'La demande d’arrêt a échoué. La commande peut encore être en cours.', waiting: 'En attente de sortie…', unavailableRecord: 'Le résultat de l’exécution est indisponible.', exitUnavailable: 'État de sortie indisponible' }),
});
function targetLocale(locale) {
  const short = String(locale ?? 'en').toLowerCase().split(/[-_]/)[0];
  return Object.hasOwn(DICTIONARIES, short) ? short : 'en';
}


function cardModel(record, locale, now = Date.now(), stopPending = false) {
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

function pause(ms, signal) {
  return new Promise(resolve => {
    const done = () => { clearTimeout(timer); signal.removeEventListener('abort', done); resolve(); };
    const timer = setTimeout(done, ms); signal.addEventListener('abort', done, { once: true });
    if (signal.aborted) done();
  });
}
/** Browser-only transport. Observation and stopping never submit model input. */
function createTransport(fetcher, baseURI) {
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

/** A native browser click directly controls the Host process. */
function createStopAction({ identity, transport, onPending, onFailure }) {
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


/** One application-owned component tree for every execution record. */
function createTerminalCard(React, localeService, transport, cssText) {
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

    const cssText = ".tcmd { color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-1); border:1px solid var(--dsw-alias-border-l1); border-radius:14px; padding:18px 20px; margin:10px 0; box-shadow:none; min-width:0; }\n.tcmd[data-tone=\"success\"] { background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 7%,var(--dsw-alias-bg-layer-1)); border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 28%,var(--dsw-alias-border-l1)); }\n.tcmd[data-tone=\"danger\"] { background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,var(--dsw-alias-bg-layer-1)); border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 28%,var(--dsw-alias-border-l1)); }\n.tcmd-eyebrow { color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.5; margin:0 0 4px; }\n.tcmd-title { font-size:16px; font-weight:650; line-height:1.5; margin:0 0 16px; }\n.tcmd-label { font-size:12px; color:var(--dsw-alias-label-secondary); line-height:1.5; margin-bottom:8px; }\n.tcmd-code { margin:0; padding:12px 14px; background:var(--dsw-alias-bg-base); border:1px solid var(--dsw-alias-border-l1); border-radius:8px; font-family:ui-monospace,SFMono-Regular,Consolas,monospace; font-size:13px; line-height:1.6; white-space:pre-wrap; overflow-wrap:anywhere; tab-size:4; }\n.tcmd-divider { display:flex; align-items:center; gap:10px; color:var(--dsw-alias-label-secondary); font-size:12px; margin:16px 0 10px; }\n.tcmd-divider::before,.tcmd-divider::after { content:\"\"; flex:1; height:1px; background:var(--dsw-alias-border-l1); }\n.tcmd-output { max-height:320px; overflow:auto; overscroll-behavior:contain; }\n.tcmd-stderr { margin-top:10px; }\n.tcmd-stderr .tcmd-label { color:var(--dsw-alias-state-error-primary); }\n.tcmd-footer { display:flex; align-items:center; gap:10px; flex-wrap:wrap; border-top:1px solid var(--dsw-alias-border-l1); margin-top:16px; padding-top:12px; }\n.tcmd-badge { display:inline-flex; align-items:center; gap:7px; border-radius:999px; padding:3px 9px; font-size:12px; line-height:1.5; color:var(--dsw-alias-brand-primary); background:color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,var(--dsw-alias-bg-layer-1)); }\n.tcmd[data-tone=\"success\"] .tcmd-badge { color:var(--dsw-alias-state-success-primary); background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 10%,var(--dsw-alias-bg-layer-1)); }\n.tcmd[data-tone=\"danger\"] .tcmd-badge { color:var(--dsw-alias-state-error-primary); background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,var(--dsw-alias-bg-layer-1)); }\n.tcmd-dot { width:6px; height:6px; border-radius:50%; background:currentColor; animation:tcmd-pulse 1.4s ease-in-out infinite; }\n.tcmd-stats { font-size:12px; color:var(--dsw-alias-label-secondary); font-variant-numeric:tabular-nums; line-height:1.5; }\n.tcmd-spacer { flex:1; }\n.tcmd-stop { border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 35%,var(--dsw-alias-border-l1)); color:var(--dsw-alias-state-error-primary); background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 6%,var(--dsw-alias-bg-layer-1)); border-radius:7px; padding:5px 10px; font-size:12px; line-height:1.5; cursor:pointer; }\n.tcmd-stop:disabled { opacity:.55; cursor:default; }\n.tcmd-stop:hover:not(:disabled) { background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,var(--dsw-alias-bg-layer-1)); }\n.tcmd-stop:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }\n.tcmd-background { font-size:12px; line-height:1.7; color:var(--dsw-alias-label-secondary); margin:12px 0 0; }\n.tcmd-notice { color:var(--dsw-alias-state-warn-primary); background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 8%,var(--dsw-alias-bg-layer-1)); border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 25%,var(--dsw-alias-border-l1)); padding:9px 12px; border-radius:8px; margin-top:10px; font-size:12px; line-height:1.6; }\n.tcmd-notice strong { display:block; font-weight:650; }\n.tcmd-cursor { display:inline-block; width:6px; height:12px; margin-left:3px; vertical-align:middle; background:var(--dsw-alias-label-secondary); animation:tcmd-blink 1.1s step-end infinite; }\n.tcmd-logpath { overflow-wrap:anywhere; }\n@keyframes tcmd-pulse { 0%,100% { opacity:1; } 50% { opacity:.35; } }\n@keyframes tcmd-blink { 50% { opacity:0; } }\n@media (prefers-reduced-motion:reduce) { .tcmd-dot,.tcmd-cursor { animation:none; } }\n@media (max-width:600px) { .tcmd { padding:14px; } .tcmd-code { padding:10px; } .tcmd-output { max-height:240px; } }\n";
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        for (const [language, dictionary] of Object.entries(DICTIONARIES)) {
          ctx.effect(() => ctx.locale.register('terminal-command-card', language, dictionary), 'terminal-command: dictionary ' + language);
        }
        const transport = createTransport(globalThis.fetch.bind(globalThis), document.baseURI);
        const Card = createTerminalCard(React, ctx.locale, transport, cssText);
        ctx.slots.inject('conversation.chat.commandview', () => ctx.slots.register({
          name: 'conversation.chat.commandview', key: 'sh',
        }, Card));
      },
    };
  },
});
