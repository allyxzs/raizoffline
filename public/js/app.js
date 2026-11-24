import * as db from './db.js';
import { sincronizar, agendarSync } from './sync.js';

const $ = document.getElementById('app');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(16).slice(2));
const fmtTempo = s => s < 60 ? s + ' s' : Math.round(s / 60) + ' min';
let aluno, catalogo = [], quiz = null;

/* ---------- inicialização ---------- */
async function iniciar() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('message', e => e.data === 'sync' && sync());
  }
  aluno = await db.get('meta', 'aluno');
  try { catalogo = await (await fetch('data/modulos.json')).json(); await db.put('meta', catalogo, 'catalogo'); }
  catch { catalogo = (await db.get('meta', 'catalogo')) || []; }
  addEventListener('online', () => { status(); sync(); });
  addEventListener('offline', status);
  addEventListener('hashchange', rota);
  $.addEventListener('click', clique);
  $.addEventListener('submit', enviarCadastro);
  status(); rota(); sync(true);
}

async function status() {
  const n = (await db.all('fila')).length, on = navigator.onLine, el = document.getElementById('status');
  el.textContent = (on ? '🟢 Online' : '🔴 Offline') + (n ? ` · ${n} p/ enviar` : '');
  el.className = 'pill ' + (on ? 'on' : 'off');
}

function aviso(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 3500);
}

async function sync(silencioso) {
  const r = await sincronizar(); await status();
  if (!silencioso) aviso(r.ok ? (r.enviados ? `✅ ${r.enviados} resultado(s) sincronizado(s)` : '✅ Tudo em dia') : '📴 Sem conexão agora. Fica salvo no aparelho.');
  if (r.ok && location.hash.startsWith('#/progresso')) rota();
}

/* ---------- rotas ---------- */
async function rota() {
  if (!aluno) return cadastro();
  const [, tela, a, b] = location.hash.split('/');
  if (tela !== 'quiz') quiz = null;
  if (tela === 'modulo') return telaModulo(a);
  if (tela === 'quiz') return iniciarQuiz(a, b);
  if (tela === 'leitura') return telaLeitura(a, b);
  if (tela === 'progresso') return telaProgresso();
  return telaInicio();
}

function cadastro() {
  $.innerHTML = `<h2>Bem-vindo(a)! 🌱</h2>
  <p>Seus dados ficam só neste aparelho até você sincronizar.</p>
  <form id="cad"><label>Seu nome<input name="nome" required maxlength="40" autocomplete="name"></label>
  <label>Código da turma (ex.: 6A-ESCOLA)<input name="turma" required maxlength="30"></label>
  <button class="btn">Começar</button></form>`;
}

async function enviarCadastro(e) {
  if (e.target.id !== 'cad') return;
  e.preventDefault();
  const f = new FormData(e.target);
  aluno = { id: uid(), nome: f.get('nome').trim(), turma: f.get('turma').trim().toUpperCase() };
  await db.put('meta', aluno, 'aluno'); location.hash = '#/'; rota(); sync(true);
}

/* ---------- início: módulos ---------- */
async function telaInicio() {
  const baixados = new Set((await db.all('modulos')).map(m => m.id));
  $.innerHTML = `<h2>Olá, ${esc(aluno.nome)} 👋</h2><p class="muted">Turma ${esc(aluno.turma)}</p>` +
    (catalogo.length ? catalogo.map(m => {
      const ok = baixados.has(m.id);
      return `<article class="card"><h3>${esc(m.titulo)}</h3><p>${esc(m.descricao)}</p>
      <p class="muted">${ok ? '✅ Baixado: funciona sem internet' : '⬇️ Cerca de ' + m.tamanhoKB + ' KB'}</p>
      ${ok ? `<a class="btn" href="#/modulo/${m.id}">Estudar</a> <button class="btn sec" data-apagar="${m.id}">Liberar espaço</button>`
           : `<button class="btn" data-baixar="${m.id}">Baixar módulo</button>`}</article>`;
    }).join('') : '<p>Conecte-se uma vez para ver os módulos disponíveis.</p>');
}

async function baixar(id) {
  const m = catalogo.find(x => x.id === id);
  aviso('Baixando…');
  try {
    const r = await fetch('data/conteudo/' + m.arquivo, { cache: 'reload' });
    if (!r.ok) throw new Error();
    await db.put('modulos', await r.json());
    aviso('✅ Pronto! Agora funciona sem internet.');
  } catch { aviso('Não deu para baixar. Tente quando tiver internet.'); }
  rota();
}

/* ---------- módulo ---------- */
async function telaModulo(id) {
  const m = await db.get('modulos', id);
  if (!m) { location.hash = '#/'; return; }
  const tent = (await db.all('tentativas')).filter(t => t.modulo === id);
  const melhor = q => Math.max(-1, ...tent.filter(t => t.quiz === q).map(t => Math.round(100 * t.acertos / t.total)));
  $.innerHTML = `<a href="#/" class="voltar">← Módulos</a><h2>${esc(m.titulo)}</h2>
  <h3>📖 Leituras e flashcards</h3>` +
    m.leituras.map(l => `<a class="item" href="#/leitura/${id}/${l.id}">${esc(l.titulo)}</a>`).join('') +
    `<h3>✏️ Quizzes</h3>` +
    m.quizzes.map(q => { const b = melhor(q.id);
      return `<a class="item" href="#/quiz/${id}/${q.id}">${esc(q.titulo)}<span class="muted">${b < 0 ? 'novo' : 'melhor: ' + b + '%'}</span></a>`; }).join('');
}

/* ---------- leitura + flashcards ---------- */
async function telaLeitura(mid, lid) {
  const m = await db.get('modulos', mid), l = m && m.leituras.find(x => x.id === lid);
  if (!l) { location.hash = '#/'; return; }
  $.innerHTML = `<a href="#/modulo/${mid}" class="voltar">← ${esc(m.titulo)}</a><h2>${esc(l.titulo)}</h2>` +
    l.texto.map(p => `<p>${esc(p)}</p>`).join('') +
    `<h3>🃏 Flashcards <small class="muted">(toque para virar)</small></h3>` +
    l.flashcards.map(([f, v]) => `<button class="flash" data-flip><span class="frente">${esc(f)}</span><span class="verso">${esc(v)}</span></button>`).join('');
}

/* ---------- quiz ---------- */
async function iniciarQuiz(mid, qid) {
  const m = await db.get('modulos', mid), q = m && m.quizzes.find(x => x.id === qid);
  if (!q) { location.hash = '#/'; return; }
  quiz = { mid, q, i: 0, acertos: 0, ini: Date.now(), resp: false };
  questao();
}

function questao() {
  const { q, i } = quiz, p = q.questoes[i];
  const ops = p.tipo === 'vf' ? [['true', 'Verdadeiro'], ['false', 'Falso']] : p.o.map((t, k) => [String(k), t]);
  $.innerHTML = `<a href="#/modulo/${quiz.mid}" class="voltar">← Sair</a>
  <p class="muted">${esc(q.titulo)} · Questão ${i + 1} de ${q.questoes.length}</p>
  <div class="barra"><div style="width:${100 * i / q.questoes.length}%"></div></div>
  <h2>${esc(p.p)}</h2>
  ${ops.map(([v, t]) => `<button class="op" data-op="${v}">${esc(t)}</button>`).join('')}
  <div id="fb"></div>`;
}

function responder(btn) {
  if (quiz.resp) return;
  quiz.resp = true;
  const p = quiz.q.questoes[quiz.i], certo = String(p.c);
  const acertou = btn.dataset.op === certo;
  if (acertou) quiz.acertos++;
  document.querySelectorAll('.op').forEach(b => { b.disabled = true; if (b.dataset.op === certo) b.classList.add('certa'); });
  if (!acertou) btn.classList.add('errada');
  const ultimo = quiz.i === quiz.q.questoes.length - 1;
  document.getElementById('fb').innerHTML = `<div class="fb ${acertou ? 'ok' : 'ruim'}"><strong>${acertou ? '🎉 Acertou!' : '🌧️ Quase lá.'}</strong> ${esc(p.e)}</div>
  <button class="btn" data-prox>${ultimo ? 'Ver resultado' : 'Próxima'}</button>`;
}

async function proxima() {
  quiz.i++; quiz.resp = false;
  if (quiz.i < quiz.q.questoes.length) return questao();
  const seg = Math.round((Date.now() - quiz.ini) / 1000), total = quiz.q.questoes.length;
  const t = { modulo: quiz.mid, quiz: quiz.q.id, acertos: quiz.acertos, total, segundos: seg, em: Date.now() };
  await db.add('tentativas', t);
  await db.add('fila', { uid: uid(), ...t });
  const pct = Math.round(100 * quiz.acertos / total);
  $.innerHTML = `<h2>${pct === 100 ? '🌟 Nota máxima!' : pct >= 50 ? '🌱 Muito bem!' : '💪 Vamos tentar de novo?'}</h2>
  <p class="grande">${quiz.acertos} de ${total} (${pct}%)</p><p>+${quiz.acertos * 10} pontos · ${fmtTempo(seg)}</p>
  <a class="btn" href="#/quiz/${quiz.mid}/${quiz.q.id}">Refazer</a> <a class="btn sec" href="#/modulo/${quiz.mid}">Voltar ao módulo</a>`;
  quiz = null; status(); agendarSync(); sync(true);
}

/* ---------- progresso ---------- */
function sequencia(ts) {
  const dias = new Set(ts.map(t => new Date(t.em).toLocaleDateString('sv')));
  const d = new Date(); let n = 0;
  if (!dias.has(d.toLocaleDateString('sv'))) d.setDate(d.getDate() - 1);
  while (dias.has(d.toLocaleDateString('sv'))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

async function telaProgresso() {
  const ts = await db.all('tentativas'), fila = await db.all('fila');
  const acertos = ts.reduce((s, t) => s + t.acertos, 0), total = ts.reduce((s, t) => s + t.total, 0);
  const seg = ts.reduce((s, t) => s + t.segundos, 0), pontos = acertos * 10, seq = sequencia(ts);
  const distintos = new Set(ts.map(t => t.modulo + t.quiz)).size;
  const badges = [
    ['🌱', 'Primeira semente', ts.length >= 1], ['🌟', 'Nota 10', ts.some(t => t.acertos === t.total)],
    ['🔥', '3 dias seguidos', seq >= 3], ['🌿', '5 quizzes feitos', ts.length >= 5], ['🌳', 'Mestre do módulo', distintos >= 10]];
  const rk = await db.get('meta', 'ranking'), ult = await db.get('meta', 'ultimaSync');
  $.innerHTML = `<h2>Meu progresso</h2>
  <div class="grade">
   <div class="stat"><b>${ts.length}</b>quizzes feitos</div><div class="stat"><b>${total ? Math.round(100 * acertos / total) : 0}%</b>de acertos</div>
   <div class="stat"><b>${fmtTempo(seg)}</b>estudados</div><div class="stat"><b>${pontos}</b>pontos</div>
   <div class="stat"><b>${seq}</b>dias seguidos</div><div class="stat"><b>${fila.length}</b>a sincronizar</div></div>
  <h3>Conquistas</h3><div class="badges">${badges.map(([i, n, ok]) => `<span class="badge ${ok ? '' : 'trava'}">${i}<small>${n}</small></span>`).join('')}</div>
  <h3>Ranking da turma ${esc(aluno.turma)}</h3>` +
    (rk && rk.lista.length ? `<ol class="rank">${rk.lista.slice(0, 10).map(a => `<li class="${a.alunoId === aluno.id ? 'eu' : ''}">${esc(a.nome)}<b>${a.pontos} pts</b></li>`).join('')}</ol>
      <p class="muted">Atualizado em ${new Date(rk.em).toLocaleString('pt-BR')}</p>` : '<p class="muted">Sincronize uma vez para ver a turma.</p>') +
    `<button class="btn" data-sync>🔄 Sincronizar agora</button>
  <p class="muted">${ult ? 'Última sincronização: ' + new Date(ult).toLocaleString('pt-BR') : 'Ainda não sincronizou.'}</p>`;
}

/* ---------- cliques ---------- */
function clique(e) {
  const d = e.target.closest('button');
  if (!d) return;
  if (d.dataset.baixar) baixar(d.dataset.baixar);
  else if (d.dataset.apagar) { if (confirm('Apagar este módulo do aparelho? Seu progresso é mantido.')) db.del('modulos', d.dataset.apagar).then(rota); }
  else if (d.dataset.op !== undefined) responder(d);
  else if ('prox' in d.dataset) proxima();
  else if ('flip' in d.dataset) d.classList.toggle('virado');
  else if ('sync' in d.dataset) sync();
}

iniciar();
