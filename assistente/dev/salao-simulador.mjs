// Simulador local do Checklist do Salão: roda o MESMO código do servidor (assistente/salao.js)
// com um banco SQLite no computador, e serve o site (a pasta do repositório) em http://localhost:8765.
// Uso (na pasta do repositório): node assistente/dev/salao-simulador.mjs
// Os dados de teste ficam em assistente/dev/salao-simulador.sqlite (não vão para o GitHub).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { SalaoDB } from '../salao.js';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(aqui, '..', '..');
const PORTA = Number(process.env.PORTA || 8765);
const ARQUIVO = process.env.BANCO || path.join(aqui, 'salao-simulador.sqlite');

// Imita o "storage.sql" do Durable Object da Cloudflare em cima do SQLite do Node.
export function bancoLocal(arquivo) {
  const db = new DatabaseSync(arquivo);
  return {
    exec(q, ...b) {
      const linhas = /^\s*(SELECT|PRAGMA|WITH)/i.test(q) ? db.prepare(q).all(...b) : (b.length ? (db.prepare(q).run(...b), []) : (db.exec(q), []));
      return { toArray: () => linhas, one: () => linhas[0], [Symbol.iterator]: () => linhas[Symbol.iterator]() };
    }
  };
}
export const novoSalao = (arquivo) => new SalaoDB({ storage: { sql: bancoLocal(arquivo) } }, {});

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const salao = novoSalao(ARQUIVO);
  http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/salao/') && req.method === 'POST') {
      const partes = []; for await (const p of req) partes.push(p);
      const r = await salao.fetch(new Request('http://x' + url.pathname, { method: 'POST', body: Buffer.concat(partes) }));
      res.writeHead(r.status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(await r.text()); return;
    }
    // o site do GitHub Pages fica em /-roleta-gabba/; aqui ele fica na raiz
    let p = decodeURIComponent(url.pathname.replace(/^\/-roleta-gabba/, ''));
    let arq = path.normalize(path.join(RAIZ, p));
    if (!arq.startsWith(RAIZ)) { res.writeHead(403); res.end(); return; }
    if (p.endsWith('/')) arq = path.join(arq, 'index.html');
    try {
      const corpo = await readFile(arq);
      res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(corpo);
    } catch (e) {
      if (!path.extname(arq) && existsSync(path.join(arq, 'index.html'))) { res.writeHead(302, { Location: url.pathname + '/' + url.search }); res.end(); return; }
      res.writeHead(404); res.end('Não encontrado');
    }
  }).listen(PORTA, () => console.log('Simulador do salão em http://localhost:' + PORTA + '/salao/?loja=gabba'));
}
