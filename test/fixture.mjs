import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { mkdir, mkdtemp } from 'node:fs/promises';

export async function fixture(t) {
  const anchor = process.env.DSH_INSTALL_DIR;
  if (!anchor) throw new Error('DSH_INSTALL_DIR is required for installed-runtime tests');
  const require = createRequire(join(anchor, 'package.json'));
  const load = name => import(pathToFileURL(require.resolve(name)).href);
  const [{ Context }, { LocalSubprocessRuntime }, { LocalBashExecutor }, { JsonStorageBackend }] = await Promise.all([
    load('@deepseek-ai/cordis'), load('@deepseek-ai/dsh-subprocess-local'), load('@deepseek-ai/dsh-bash-local'), load('@deepseek-ai/dsh-storage-json'),
  ]);
  await mkdir(new URL('../../terminal-command-work/test-data/', import.meta.url), { recursive: true });
  const root = await mkdtemp(new URL('../../terminal-command-work/test-data/run-', import.meta.url).pathname);
  const ctx = new Context();
  const sub = ctx.plugin(LocalSubprocessRuntime);
  await sub;
  const bash = ctx.plugin(LocalBashExecutor, { cwd: root, graceMs: 100, maxOutputBytes: 4096 });
  await bash;
  const backend = new JsonStorageBackend(join(root, 'records'));
  const unit = await backend.kv.open({ name: 'fixture_runs', version: 1, tables: ['runs'], hasGlobal: false, layout: 'per-record' });
  t.after(async () => { await backend.close(); await bash.dispose(); await sub.dispose(); });
  return { ctx, root, unit, backend, shell: ctx.shell, load, require };
}
