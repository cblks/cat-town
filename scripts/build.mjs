import { build } from 'esbuild'
import { cp, readFile, writeFile, mkdir, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
await mkdir('dist', { recursive: true })
await cp('public', 'dist', { recursive: true })
await build({
  entryPoints: ['src/app.js'],
  outfile: 'dist/app.js',
  bundle: true,
  format: 'esm',
  minify: true,
  legalComments: 'eof',
  loader: { '.svg': 'text' },
  external: ['/kuaile.ttf'],
  target: ['ios16', 'chrome100', 'firefox115'],
})
const files = (await readdir('public', { recursive: true, withFileTypes: true }))
  .filter((f) => f.isFile())
  .map(
    (f) =>
      '/' +
      f.parentPath
        .replaceAll('\\', '/')
        .split('public')
        .at(-1)
        .split('/')
        .filter(Boolean)
        .concat(f.name)
        .join('/'),
  )
  .concat(['/app.js', '/app.css'])
const sw = await readFile('src/worker.js', 'utf8')
const hash = createHash('sha256').update(sw)
for (const url of files) hash.update(await readFile('dist' + url))
await writeFile(
  'dist/sw.js',
  sw
    .replace('@@VERSION@@', hash.digest('hex').slice(0, 14))
    .replace(/\[\s*['"]__PRECACHE__['"]\s*\]/, JSON.stringify(files)),
)
