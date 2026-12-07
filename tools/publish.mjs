// Copies the single-file build to the repository root, where GitHub Pages serves it from.
// Fails if the page would need anything from outside itself.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(fileURLToPath(import.meta.url), '../..');
let html = readFileSync(path.join(root, 'dist', 'index.html'), 'utf8');

// Vite puts the inlined game in <head>. Move it to the end of <body> (a module still runs after parsing),
// so the loading screen can paint while the rest of the file is still downloading.
const start = html.indexOf('<script type="module"');
const end = html.indexOf('</script>', start) + '</script>'.length;
const head = html.indexOf('</head>');
if (start < 0 || start > head) {
  console.error('publish refused: the game script is not where it was expected');
  process.exit(1);
}
const game = html.slice(start, end);
html = html.slice(0, start) + html.slice(end);
const close = html.lastIndexOf('</body>');
html = html.slice(0, close) + game + '\n' + html.slice(close);

const problems = [];
if (/<script[^>]+\ssrc=/i.test(html)) problems.push('a script is loaded from a separate file');
if (/<link[^>]+rel=["']?(stylesheet|modulepreload)/i.test(html)) problems.push('a stylesheet or module is loaded from a separate file');
if (problems.length) {
  console.error('publish refused:', problems.join('; '));
  process.exit(1);
}
writeFileSync(path.join(root, 'index.html'), html);
console.log(`index.html: ${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MB`);
