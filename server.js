// Servidor mínimo (sem dependências): serve o PWA e recebe a sincronização.
// Uso: node server.js  ->  http://localhost:3000
// Variáveis: PORT (padrão 3000) · RAIZ_DADOS (arquivo de eventos, padrão ./dados.json)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json' };
const LIMITE_CORPO = 1_000_000; // 1 MB de eventos por sincronização é muito
const MAX_EVENTOS = 1000;

const texto = (v, max) => typeof v === 'string' && v.trim().length >= 1 && v.trim().length <= max;
export const normalizarTurma = t => String(t ?? '').trim().toUpperCase();

// Um evento válido tem números coerentes: sem isso, um único registro ruim
// envenenava o ranking da turma inteira com NaN para sempre.
export function eventoValido(e) {
  return !!e && typeof e === 'object'
    && texto(e.uid, 128) && texto(e.modulo, 80) && texto(e.quiz, 80)
    && Number.isInteger(e.acertos) && Number.isInteger(e.total)
    && e.total >= 1 && e.total <= 200 && e.acertos >= 0 && e.acertos <= e.total
    && Number.isFinite(e.segundos) && e.segundos >= 0 && e.segundos <= 86400
    && Number.isFinite(e.em) && e.em > 0;
}

export function alunoValido(a) {
  return !!a && typeof a === 'object'
    && texto(a.id, 128) && texto(a.nome, 60) && texto(a.turma, 30);
}

export function rankingDe(eventos, turma) {
  const por = {};
  for (const e of eventos) {
    if (!eventoValido(e) || normalizarTurma(e.turma) !== turma) continue; // ignora legado inválido
    const a = por[e.alunoId] ||= { alunoId: e.alunoId, nome: e.nome, pontos: 0, quizzes: 0, acertos: 0, total: 0, segundos: 0, ultimo: 0 };
    a.pontos += e.acertos * 10; a.quizzes++; a.acertos += e.acertos; a.total += e.total; a.segundos += e.segundos;
    if (e.em >= a.ultimo) { a.ultimo = e.em; if (texto(e.nome, 60)) a.nome = e.nome; }
  }
  return Object.values(por).sort((x, y) => y.pontos - x.pontos || y.acertos - x.acertos);
}

export function criarServidor({ dadosFile = process.env.RAIZ_DADOS || path.join(RAIZ, 'dados.json'),
                                publicDir = path.join(RAIZ, 'public') } = {}) {
  const PUB = path.resolve(publicDir);
  const ler = () => { try { const d = JSON.parse(fs.readFileSync(dadosFile, 'utf8')); return Array.isArray(d.eventos) ? d : { eventos: [] }; } catch { return { eventos: [] }; } };
  const gravar = d => { // escrita atômica: nunca deixa dados.json pela metade
    const tmp = dadosFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(d));
    fs.renameSync(tmp, dadosFile);
  };
  const json = (res, code, obj) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
    res.end(JSON.stringify(obj));
  };

  return http.createServer((req, res) => {
    let u;
    try { u = new URL(req.url, 'http://localhost'); } catch { return json(res, 400, { ok: false, erro: 'url inválida' }); }

    if (u.pathname === '/api/sync' && req.method === 'POST') {
      const partes = []; let tamanho = 0, estourou = false;
      req.on('data', c => {
        tamanho += c.length;
        if (tamanho > LIMITE_CORPO) { if (!estourou) { estourou = true; json(res, 413, { ok: false, erro: 'corpo grande demais' }); } req.destroy(); return; }
        partes.push(c);
      });
      req.on('end', () => {
        if (estourou) return;
        let corpo;
        try { corpo = JSON.parse(Buffer.concat(partes).toString('utf8')); }
        catch { return json(res, 400, { ok: false, erro: 'json inválido' }); }
        const { aluno, eventos } = corpo ?? {};
        if (!alunoValido(aluno)) return json(res, 400, { ok: false, erro: 'aluno inválido' });
        if (!Array.isArray(eventos) || eventos.length > MAX_EVENTOS) {
          return json(res, 400, { ok: false, erro: 'eventos deve ser uma lista de até ' + MAX_EVENTOS });
        }
        const d = ler(), vistos = new Set(d.eventos.map(e => e && e.uid));
        let aceitos = 0, duplicados = 0, ignorados = 0;
        for (const e of eventos) {
          if (!eventoValido(e)) { ignorados++; continue; }
          if (vistos.has(e.uid)) { duplicados++; continue; }
          vistos.add(e.uid); // duplicado dentro do mesmo lote também conta uma vez só
          d.eventos.push({ uid: e.uid, modulo: e.modulo, quiz: e.quiz, acertos: e.acertos, total: e.total,
            segundos: e.segundos, em: e.em, alunoId: aluno.id, nome: aluno.nome.trim(), turma: normalizarTurma(aluno.turma) });
          aceitos++;
        }
        if (aceitos) gravar(d);
        json(res, 200, { ok: true, aceitos, duplicados, ignorados });
      });
      req.on('error', () => {});
      return;
    }
    if (u.pathname === '/api/ranking' && req.method === 'GET') {
      return json(res, 200, rankingDe(ler().eventos, normalizarTurma(u.searchParams.get('turma'))));
    }
    if (u.pathname.startsWith('/api/')) return json(res, 404, { ok: false, erro: 'rota não encontrada' });
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }

    let caminho;
    try { caminho = decodeURIComponent(u.pathname); }
    catch { res.writeHead(400); return res.end('URL inválida'); } // URI malformada não derruba o servidor
    const f = path.resolve(PUB, '.' + (caminho === '/' ? '/index.html' : caminho));
    if (f !== PUB && !f.startsWith(PUB + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(f, (err, data) => {
      if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Não encontrado'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream',
        'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      res.end(req.method === 'HEAD' ? undefined : data);
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const PORT = process.env.PORT || 3000;
  criarServidor().listen(PORT, () => console.log(`🌱 Raiz Offline em http://localhost:${PORT}  (professor: /professor.html)`));
}
