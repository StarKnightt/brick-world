// Copies the single-file build to the repository root, where GitHub Pages serves it from.
// Fails if the page would need anything from outside itself.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(fileURLToPath(import.meta.url), '../..');
const html = readFileSync(path.join(root, 'dist', 'index.html'), 'utf8');

const problems = [];
if (/<script[^>]+\ssrc=/i.test(html)) problems.push('a script is loaded from a separate file');
if (/<link[^>]+rel=["']?(stylesheet|modulepreload)/i.test(html)) problems.push('a stylesheet or module is loaded from a separate file');
if (problems.length) {
  console.error('publish refused:', problems.join('; '));
  process.exit(1);
}
writeFileSync(path.join(root, 'index.html'), html);
console.log(`index.html: ${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MB`);
