// Servidor mínimo (sem dependências): serve o PWA e recebe a sincronização.
// Uso: node server.js  ->  http://localhost:3000
const http = require('http'), fs = require('fs'), path = require('path');
const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const DBF = path.join(__dirname, 'dados.json');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const ler = () => { try { return JSON.parse(fs.readFileSync(DBF, 'utf8')); } catch { return { eventos: [] }; } };
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

function ranking(turma) {
  const por = {};
  for (const e of ler().eventos.filter(e => e.turma === turma)) {
    const a = por[e.alunoId] ||= { alunoId: e.alunoId, nome: e.nome, pontos: 0, quizzes: 0, acertos: 0, total: 0, segundos: 0, ultimo: 0 };
    a.pontos += e.acertos * 10; a.quizzes++; a.acertos += e.acertos; a.total += e.total; a.segundos += e.segundos; a.ultimo = Math.max(a.ultimo, e.em);
  }
  return Object.values(por).sort((x, y) => y.pontos - x.pontos);
}

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  if (u.pathname === '/api/sync' && req.method === 'POST') {
    let b = ''; req.on('data', c => { b += c; if (b.length > 1e6) req.destroy(); });
    req.on('end', () => {
      try {
        const { aluno, eventos } = JSON.parse(b), d = ler(), vistos = new Set(d.eventos.map(e => e.uid));
        for (const e of eventos) if (!vistos.has(e.uid)) d.eventos.push({ ...e, alunoId: aluno.id, nome: aluno.nome, turma: aluno.turma });
        fs.writeFileSync(DBF, JSON.stringify(d)); json(res, 200, { ok: true });
      } catch { json(res, 400, { ok: false }); }
    });
    return;
  }
  if (u.pathname === '/api/ranking') return json(res, 200, ranking(u.searchParams.get('turma') || ''));
  let f = path.normalize(path.join(PUB, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)));
  if (!f.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Não encontrado'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}).listen(PORT, () => console.log(`🌱 Raiz Offline em http://localhost:${PORT}  (professor: /professor.html)`));
