import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const files = ['ui/locales.js', 'ui/model.js', 'ui/transport.js', 'ui/stop-action.js', 'ui/card.js'];
const parts = [];
for (const file of files) {
  const source = await readFile(new URL(file, root), 'utf8');
  const plain = source.replace(/^import[^\n]*\n/gm, '').replace(/^export /gm, '');
  if (/\bimport\s|\bexport\s/.test(plain)) throw new Error(`Unsupported module syntax in ${file}`);
  parts.push(plain);
}
const css = await readFile(new URL('ui/card.css', root), 'utf8');
const bundle = `window.__ModuleLoader__.load({
  id: 'dsh-terminal-command',
  factory(require) {
    const React = require('react');
${parts.join('\n')}
    const cssText = ${JSON.stringify(css)};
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
`;
await writeFile(new URL('client.js', root), bundle, 'utf8');
console.log('Built client.js from fixed UI sources.');
