// Bundles the whole game into one HTML file that opens with a double-click.
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const { outputFiles } = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'esm',
  loader: { '.jpg': 'dataurl' },
  outdir: 'out',
  write: false,
});
const js = outputFiles.find((f) => f.path.endsWith('.js')).text.replaceAll('</script', '<\\/script');
const css = outputFiles.find((f) => f.path.endsWith('.css'))?.text ?? '';
const html = (await readFile('index.html', 'utf8'))
  .replace(/^.*(manifest\.webmanifest|icon-192\.png).*\n/gm, '') // no neighbours to link to
  .replace('</head>', () => `<style>${css}</style></head>`)
  .replace('<script type="module" src="/src/main.js"></script>', () => `<script type="module">${js}</script>`);

await mkdir('single', { recursive: true });
await writeFile('single/West-Lothian-Cup.html', html);
