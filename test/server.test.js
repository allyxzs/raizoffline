import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { criarServidor, eventoValido, alunoValido, rankingDe } from '../server.js';

let servidor, base, dadosFile;
const aluno = { id: 'a1', nome: 'Ana', turma: '6a-escola' };
const evento = (uid, extra = {}) => ({ uid, modulo: 'matematica-6', quiz: 'n1', acertos: 2, total: 2, segundos: 30, em: 1700000000000, ...extra });

before(async () => {
  dadosFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'raiz-')), 'dados.json');
  servidor = criarServidor({ dadosFile });
  await new Promise(ok => servidor.listen(0, ok));
  base = `http://127.0.0.1:${servidor.address().port}`;
});
after(() => servidor.close());

const post = corpo => fetch(base + '/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
const ranking = async turma => (await fetch(base + '/api/ranking?turma=' + turma)).json();

test('sync aceita eventos e ranking soma pontos', async () => {
  const r = await post({ aluno, eventos: [evento('u1')] });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, aceitos: 1, duplicados: 0, ignorados: 0 });
  const rk = await ranking('6A-ESCOLA');
  assert.equal(rk.length, 1);
  assert.equal(rk[0].pontos, 20);
  assert.equal(rk[0].nome, 'Ana');
});

test('uid duplicado no mesmo lote e em reenvio conta uma vez só', async () => {
  const r = await post({ aluno, eventos: [evento('u2'), evento('u2'), evento('u1')] });
  assert.deepEqual(await r.json(), { ok: true, aceitos: 1, duplicados: 2, ignorados: 0 });
  const rk = await ranking('6A-ESCOLA');
  assert.equal(rk[0].quizzes, 2);
  assert.equal(rk[0].pontos, 40);
});

test('turma é normalizada: minúscula no sync, maiúscula na consulta do professor', async () => {
  assert.equal((await ranking('6a-escola')).length, 1);
  assert.equal((await ranking(' 6A-ESCOLA ')).length, 1);
});

test('eventos inválidos são ignorados sem envenenar o ranking', async () => {
  const r = await post({ aluno, eventos: [
    evento('u3', { acertos: 9999 }),          // trapaça: mais acertos que questões
    { uid: 'u4' },                             // campos faltando (virava NaN)
    evento('u5', { total: 0 }),
    evento('u6', { segundos: -1 }),
    'não é objeto'
  ] });
  assert.deepEqual(await r.json(), { ok: true, aceitos: 0, duplicados: 0, ignorados: 5 });
  const rk = await ranking('6A-ESCOLA');
  assert.equal(rk[0].pontos, 40);
  assert.ok(Number.isFinite(rk[0].acertos));
});

test('aluno inválido ou eventos não-lista retornam 400 (cliente mantém a fila)', async () => {
  assert.equal((await post({ eventos: [] })).status, 400);
  assert.equal((await post({ aluno: { id: 'x' }, eventos: [] })).status, 400);
  assert.equal((await post({ aluno, eventos: 'abc' })).status, 400);
  assert.equal((await post({ aluno, eventos: Array(1001).fill(evento('z')) })).status, 400);
});

test('json inválido retorna 400 e corpo gigante retorna 413', async () => {
  const r1 = await fetch(base + '/api/sync', { method: 'POST', body: '{quebrado' });
  assert.equal(r1.status, 400);
  const r2 = await fetch(base + '/api/sync', { method: 'POST', body: 'x'.repeat(1_100_000) });
  assert.equal(r2.status, 413);
});

test('URI malformada retorna 400 e o servidor continua vivo', async () => {
  const r = await fetch(base + '/%E0%A4%A');
  assert.equal(r.status, 400);
  assert.equal((await fetch(base + '/api/ranking?turma=6A-ESCOLA')).status, 200);
});

test('path traversal para pasta irmã com prefixo igual é barrado', async () => {
  const r = await fetch(base + '/..%2fserver.js');
  assert.equal(r.status, 403);
  const r2 = await fetch(base + '/%2e%2e%2fdados.json');
  assert.ok([403, 404].includes(r2.status));
});

test('estáticos: index, js com MIME certo, 404 e HEAD', async () => {
  const home = await fetch(base + '/');
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Raiz Offline/);
  const js = await fetch(base + '/js/app.js');
  assert.match(js.headers.get('content-type'), /text\/javascript/);
  assert.equal((await fetch(base + '/nao-existe.html')).status, 404);
  const head = await fetch(base + '/', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
});

test('rota de API desconhecida retorna 404 em JSON', async () => {
  const r = await fetch(base + '/api/qualquer');
  assert.equal(r.status, 404);
  assert.equal((await r.json()).ok, false);
});

test('rankingDe ignora legado inválido e usa o nome mais recente', () => {
  const rk = rankingDe([
    { ...evento('l1'), alunoId: 'a9', nome: 'Nome Antigo', turma: '6A' },
    { uid: 'l2', alunoId: 'a9', turma: '6A' }, // legado quebrado
    { ...evento('l3', { em: 1700000100000 }), alunoId: 'a9', nome: 'Nome Novo', turma: '6a' }
  ], '6A');
  assert.equal(rk.length, 1);
  assert.equal(rk[0].nome, 'Nome Novo');
  assert.equal(rk[0].quizzes, 2);
});

test('validadores unitários', () => {
  assert.ok(eventoValido(evento('v1')));
  assert.ok(!eventoValido(evento('v2', { acertos: 1.5 })));
  assert.ok(!eventoValido(null));
  assert.ok(alunoValido(aluno));
  assert.ok(!alunoValido({ id: 'a', nome: '   ', turma: '6A' }));
});
