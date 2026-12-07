// Serves the built index.html on localhost. Ctrl+C stops it.
//   node tools/serve.mjs [port]
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(fileURLToPath(import.meta.url), '../..');
const port = Number(process.argv[2]) || 4173;
const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname !== '/' && pathname !== '/index.html') {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(readFileSync(path.join(root, 'index.html')));
});

const stop = (code) => {
  server.close();
  server.closeAllConnections();
  process.exit(code);
};
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
process.on('uncaughtException', (e) => { console.error(e); stop(1); });
process.on('unhandledRejection', (e) => { console.error(e); stop(1); });

server.listen(port, '127.0.0.1', () => console.log(`Brick World: http://127.0.0.1:${port}/`));
