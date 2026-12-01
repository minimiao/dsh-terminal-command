import test from 'node:test';
import assert from 'node:assert/strict';
const module = await import('../ui/model.js').catch(error => { if (error.code === 'ERR_MODULE_NOT_FOUND') return {}; throw error; });
const render = (...args) => { assert.equal(typeof module.cardModel, 'function', 'card model is not implemented'); return module.cardModel(...args); };
const base = () => ({ command: '  echo "<script>你</script>"\n', status: 'running', startedAt: 1000, finishedAt: null, lines: 128, stdout: { text: '  raw\r\n<script>bad</script>', truncated: false }, stderr: { text: 'stderr\n', truncated: false }, exitCode: null, contextDelivery: 'pending', stoppedByUser: false });

test('the fixed card displays command and output verbatim while localizing chrome', () => {
  const r = base(); const zh = render(r, 'zh', 4400);
  assert.equal(zh.title, '终端命令'); assert.equal(zh.outputLabel, '输出'); assert.equal(zh.command, r.command); assert.equal(zh.stdout, r.stdout.text); assert.equal(zh.stderr, 'stderr\n');
  assert.equal(zh.stopLabel, '终止'); assert.equal(zh.showStop, true); assert.equal(zh.elapsed, '00:03.4'); assert.equal(zh.stats, '128 行 · 00:03.4');
  const en = render(r, 'en', 4400); assert.equal(en.title, 'Terminal command'); assert.equal(en.outputLabel, 'Output'); assert.equal(en.command, r.command); assert.equal(en.stats, '128 lines · 00:03.4');
});
test('a stop request stays transitional until the authoritative exit arrives', () => {
  const r = base(); const pending = render(r, 'en', 5000, true);
  assert.equal(pending.stopLabel, 'Stopping…'); assert.equal(pending.stopDisabled, true); assert.equal(pending.showStop, true); assert.equal(pending.tone, 'neutral');
  r.status = 'killed'; r.stoppedByUser = true; r.finishedAt = 6200;
  const killed = render(r, 'zh', 99000, true); assert.equal(killed.showStop, false); assert.equal(killed.eyebrow, '命令执行 · 已终止'); assert.equal(killed.stats, '由用户终止 · 00:05.2');
});
test('normal nonzero exit and external interruption are never attributed to the user', () => {
  const r = base(); Object.assign(r, { status: 'failed', exitCode: 2, finishedAt: 2400 });
  assert.equal(render(r, 'en', 3000).badge, 'exit 2'); assert.equal(render(r, 'en', 3000).showStop, false);
  Object.assign(r, { status: 'killed', exitCode: null });
  assert.equal(render(r, 'en', 3000).stats, '128 lines · 00:01.4');
});
test('completion and delivery labels reflect actual Host outcomes', () => {
  const r = base(); const pending = render(r, 'zh', 4400); assert.ok(!pending.background.includes('已回传'));
  r.contextDelivery = 'delivered'; assert.equal(render(r, 'zh', 4400).background, '由用户手动触发，以完整权限在本机执行；输出已回传至对话。');
  r.contextDelivery = 'failed'; assert.equal(render(r, 'en', 4400).deliveryFailed, true);
  r.stdout.truncated = true; assert.equal(render(r, 'en', 4400).truncated, true);
});
test('fixed dictionaries support target locales and unknown locales fall back explicitly', () => {
  assert.equal(render(base(), 'ja-JP', 2000).title, 'ターミナルコマンド');
  assert.equal(render(base(), 'fr', 2000).title, 'Commande de terminal');
  assert.equal(render(base(), 'unsupported', 2000).locale, 'en');
});
