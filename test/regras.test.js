import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fmtTempo, sequencia, missaoDoDia, MISSOES, validarModulo } from '../public/js/regras.js';

const PUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const lerJson = p => JSON.parse(fs.readFileSync(path.join(PUB, p), 'utf8'));

test('fmtTempo: segundos, minutos e horas', () => {
  assert.equal(fmtTempo(0), '0 s');
  assert.equal(fmtTempo(45), '45 s');
  assert.equal(fmtTempo(90), '1 min');
  assert.equal(fmtTempo(3600), '1 h');
  assert.equal(fmtTempo(3661), '1 h 1 min');
  assert.equal(fmtTempo(-5), '0 s');
});

test('sequencia conta dias seguidos terminando hoje ou ontem', () => {
  const hoje = new Date(); hoje.setHours(12, 0, 0, 0);
  const dia = n => ({ em: hoje.getTime() - n * 86400000 });
  assert.equal(sequencia([], hoje.getTime()), 0);
  assert.equal(sequencia([dia(0), dia(1), dia(2)], hoje.getTime()), 3);
  assert.equal(sequencia([dia(1), dia(2)], hoje.getTime()), 2); // ainda não estudou hoje
  assert.equal(sequencia([dia(0), dia(2)], hoje.getTime()), 1); // buraco ontem quebra
  assert.equal(sequencia([dia(0), dia(0), dia(1)], hoje.getTime()), 2); // mesmo dia não dobra
});

test('missaoDoDia é determinística na data e mede só tentativas de hoje', () => {
  const agora = new Date(); agora.setHours(12, 0, 0, 0);
  const a = missaoDoDia([], agora.getTime());
  const b = missaoDoDia([], agora.getTime());
  assert.equal(a.id, b.id);
  assert.ok(MISSOES.some(m => m.id === a.id));
  assert.equal(a.progresso, 0);
  assert.equal(a.concluida, false);
  const ontem = { em: agora.getTime() - 86400000, acertos: 99, segundos: 9999 };
  assert.equal(missaoDoDia([ontem], agora.getTime()).progresso, 0);
  const muitas = Array.from({ length: 10 }, () => ({ em: agora.getTime(), acertos: 10, segundos: 600 }));
  const feita = missaoDoDia(muitas, agora.getTime());
  assert.equal(feita.concluida, true);
  assert.equal(feita.progresso, feita.meta); // progresso não passa da meta
});

test('validarModulo aceita os módulos reais e rejeita conteúdo quebrado', () => {
  for (const m of lerJson('data/modulos.json')) {
    assert.equal(validarModulo(lerJson('data/conteudo/' + m.arquivo), m.id), null, m.id);
  }
  assert.match(validarModulo(null), /objeto/);
  assert.match(validarModulo({ id: 'x', titulo: 'X' }), /leituras/);
  const quebrado = { id: 'x', titulo: 'X', leituras: [], quizzes: [{ id: 'q', titulo: 'Q', questoes: [{ tipo: 'mc', p: '?', o: ['a', 'b'], c: 5, e: '' }] }] };
  assert.match(validarModulo(quebrado), /fora das opções/);
  const vfQuebrado = { id: 'x', titulo: 'X', leituras: [], quizzes: [{ id: 'q', titulo: 'Q', questoes: [{ tipo: 'vf', p: '?', c: 'sim', e: '' }] }] };
  assert.match(validarModulo(vfQuebrado), /booleana/);
  assert.match(validarModulo({ id: 'outro', titulo: 'X', leituras: [], quizzes: [] }, 'esperado'), /não bate/);
});

test('catálogo: arquivos existem, ids batem e tamanhoKB é honesto', () => {
  const catalogo = lerJson('data/modulos.json');
  assert.ok(catalogo.length >= 2);
  for (const m of catalogo) {
    const arquivo = path.join(PUB, 'data/conteudo', m.arquivo);
    const conteudo = lerJson('data/conteudo/' + m.arquivo);
    assert.equal(conteudo.id, m.id);
    const kb = Math.round(fs.statSync(arquivo).size / 1024);
    assert.ok(Math.abs(kb - m.tamanhoKB) <= 1, `${m.id}: catálogo diz ${m.tamanhoKB} KB, arquivo tem ${kb} KB`);
    assert.ok(conteudo.quizzes.length >= 5 && conteudo.leituras.length >= 3);
  }
});

test('manifest e service worker apontam para arquivos que existem', () => {
  const manifest = lerJson('manifest.webmanifest');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  for (const icone of manifest.icons) assert.ok(fs.existsSync(path.join(PUB, icone.src)), icone.src);
  const sw = fs.readFileSync(path.join(PUB, 'sw.js'), 'utf8');
  const shell = sw.match(/const SHELL = \[([\s\S]*?)\]/)[1].match(/'([^']+)'/g).map(s => s.slice(1, -1));
  for (const item of shell) {
    if (item === './') continue;
    assert.ok(fs.existsSync(path.join(PUB, item)), 'SHELL: ' + item);
  }
});

test('nenhum caminho absoluto de API ou raiz no cliente (funciona sob subpath)', () => {
  for (const arquivo of ['js/app.js', 'js/sync.js', 'sw.js', 'professor.html', 'index.html']) {
    const texto = fs.readFileSync(path.join(PUB, arquivo), 'utf8');
    assert.ok(!/fetch\(\s*['"]\/api\//.test(texto) && !texto.includes("startsWith('/api/')"), arquivo + ' usa /api absoluto');
    assert.ok(!texto.includes('href="/"'), arquivo + ' usa href="/" absoluto');
  }
});
