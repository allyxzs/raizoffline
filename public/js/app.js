import * as db from './db.js';
import { sincronizar, agendarSync } from './sync.js';
import { fmtTempo, sequencia, missaoDoDia, validarModulo } from './regras.js';

const $ = document.getElementById('app');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(16).slice(2));
let aluno, catalogo = [], quiz = null;

/* ---------- inicialização ---------- */
async function iniciar() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('message', e => e.data === 'sync' && sync());
  }
  aluno = await db.get('meta', 'aluno');
  try {
    const r = await fetch('data/modulos.json');
    if (!r.ok) throw new Error();
    catalogo = await r.json();
    if (!Array.isArray(catalogo)) throw new Error();
    await db.put('meta', catalogo, 'catalogo');
  } catch { catalogo = (await db.get('meta', 'catalogo')) || []; }
  addEventListener('online', () => { status(); sync(); });
  addEventListener('offline', status);
  addEventListener('hashchange', rota);
  $.addEventListener('click', clique);
  $.addEventListener('submit', enviarCadastro);
  $.addEventListener('change', importarBackup);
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
  if (!silencioso) {
    aviso(r.ok ? (r.enviados ? `✅ ${r.enviados} resultado(s) sincronizado(s)` : '✅ Tudo em dia')
      : r.motivo === 'sem-servidor' ? '🌐 Sem servidor de sincronização aqui. Fica salvo no aparelho.'
      : '📴 Sem conexão agora. Fica salvo no aparelho.');
  }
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
  const nome = String(f.get('nome') || '').trim(), turma = String(f.get('turma') || '').trim().toUpperCase();
  if (!nome || !turma) { aviso('Preencha seu nome e o código da turma.'); return; }
  aluno = { id: uid(), nome, turma };
  await db.put('meta', aluno, 'aluno'); location.hash = '#/'; rota(); sync(true);
}

/* ---------- início: módulos + missão do dia ---------- */
function cartaoMissao(tentativas) {
  const m = missaoDoDia(tentativas);
  const pct = Math.round(100 * m.progresso / m.meta);
  return `<article class="card"><h3>${m.icone} Missão de hoje</h3>
  <p>${esc(m.texto)} ${m.concluida ? '✅ <strong>Concluída!</strong>' : `<span class="muted">(${m.progresso} de ${m.meta})</span>`}</p>
  <div class="barra"><div style="width:${pct}%"></div></div></article>`;
}

async function telaInicio() {
  const baixados = new Set((await db.all('modulos')).map(m => m.id));
  const tentativas = await db.all('tentativas');
  $.innerHTML = `<h2>Olá, ${esc(aluno.nome)} 👋</h2><p class="muted">Turma ${esc(aluno.turma)}</p>` +
    cartaoMissao(tentativas) +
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
  if (!m) return;
  aviso('Baixando…');
  try {
    const r = await fetch('data/conteudo/' + m.arquivo, { cache: 'reload' });
    if (!r.ok) throw new Error();
    const conteudo = await r.json();
    const problema = validarModulo(conteudo, id);
    if (problema) throw new Error(problema);
    await db.put('modulos', conteudo);
    aviso('✅ Pronto! Agora funciona sem internet.');
  } catch { aviso('Não deu para baixar. Tente quando tiver internet.'); }
  rota();
}

/* ---------- módulo ---------- */
async function telaModulo(id) {
  const m = await db.get('modulos', id);
  if (!m || validarModulo(m, id)) { location.hash = '#/'; return; }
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
  const m = await db.get('modulos', mid), l = m && Array.isArray(m.leituras) && m.leituras.find(x => x.id === lid);
  if (!l) { location.hash = '#/'; return; }
  $.innerHTML = `<a href="#/modulo/${mid}" class="voltar">← ${esc(m.titulo)}</a><h2>${esc(l.titulo)}</h2>` +
    l.texto.map(p => `<p>${esc(p)}</p>`).join('') +
    `<h3>🃏 Flashcards <small class="muted">(toque para virar)</small></h3>` +
    l.flashcards.map(([f, v]) => `<button class="flash" data-flip><span class="frente">${esc(f)}</span><span class="verso">${esc(v)}</span></button>`).join('');
}

/* ---------- quiz ---------- */
async function iniciarQuiz(mid, qid) {
  const m = await db.get('modulos', mid), q = m && Array.isArray(m.quizzes) && m.quizzes.find(x => x.id === qid);
  if (!q) { location.hash = '#/'; return; }
  quiz = { mid, q, i: 0, acertos: 0, ini: Date.now(), resp: false, avancando: false, questaoEm: 0 };
  questao();
}

function questao() {
  const { q, i } = quiz, p = q.questoes[i];
  quiz.questaoEm = Date.now();
  const ops = p.tipo === 'vf' ? [['true', 'Verdadeiro'], ['false', 'Falso']] : p.o.map((t, k) => [String(k), t]);
  $.innerHTML = `<a href="#/modulo/${quiz.mid}" class="voltar">← Sair</a>
  <p class="muted">${esc(q.titulo)} · Questão ${i + 1} de ${q.questoes.length}</p>
  <div class="barra"><div style="width:${100 * i / q.questoes.length}%"></div></div>
  <h2>${esc(p.p)}</h2>
  ${ops.map(([v, t]) => `<button class="op" data-op="${v}">${esc(t)}</button>`).join('')}
  <div id="fb"></div>`;
}

function responder(btn) {
  if (!quiz || quiz.resp) return;
  // Toque duplo em "Próxima" caía na alternativa da questão seguinte:
  // ignora respostas nos primeiros 300 ms de cada questão.
  if (Date.now() - quiz.questaoEm < 300) return;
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
  if (!quiz || quiz.avancando) return;
  quiz.avancando = true;
  quiz.i++; quiz.resp = false;
  if (quiz.i < quiz.q.questoes.length) { quiz.avancando = false; return questao(); }
  const seg = Math.round((Date.now() - quiz.ini) / 1000), total = quiz.q.questoes.length;
  const t = { modulo: quiz.mid, quiz: quiz.q.id, acertos: quiz.acertos, total, segundos: seg, em: Date.now() };
  await db.add('tentativas', t);
  await db.add('fila', { uid: uid(), ...t });
  const pct = Math.round(100 * quiz.acertos / total);
  const missao = missaoDoDia(await db.all('tentativas'));
  $.innerHTML = `<h2>${pct === 100 ? '🌟 Nota máxima!' : pct >= 50 ? '🌱 Muito bem!' : '💪 Vamos tentar de novo?'}</h2>
  <p class="grande">${quiz.acertos} de ${total} (${pct}%)</p><p>+${quiz.acertos * 10} pontos · ${fmtTempo(seg)}</p>
  <p>${missao.icone} Missão de hoje: ${esc(missao.texto)} — ${missao.concluida ? 'concluída ✅' : `${missao.progresso} de ${missao.meta}`}</p>
  <button class="btn" data-refazer="${quiz.mid}/${quiz.q.id}">Refazer</button> <a class="btn sec" href="#/modulo/${quiz.mid}">Voltar ao módulo</a>`;
  quiz = null; status(); agendarSync(); sync(true);
}

/* ---------- progresso ---------- */
async function telaProgresso() {
  const ts = await db.all('tentativas'), fila = await db.all('fila');
  const acertos = ts.reduce((s, t) => s + t.acertos, 0), total = ts.reduce((s, t) => s + t.total, 0);
  const seg = ts.reduce((s, t) => s + t.segundos, 0), pontos = acertos * 10, seq = sequencia(ts);
  const distintos = new Set(ts.map(t => t.modulo + '|' + t.quiz)).size;
  const badges = [
    ['🌱', 'Primeira semente', ts.length >= 1], ['🌟', 'Nota 10', ts.some(t => t.acertos === t.total)],
    ['🔥', '3 dias seguidos', seq >= 3], ['🌿', '5 quizzes feitos', ts.length >= 5], ['🌳', 'Mestre do módulo', distintos >= 10]];
  const rk = await db.get('meta', 'ranking'), ult = await db.get('meta', 'ultimaSync');
  $.innerHTML = `<h2>Meu progresso</h2>` + cartaoMissao(ts) + `
  <div class="grade">
   <div class="stat"><b>${ts.length}</b>quizzes feitos</div><div class="stat"><b>${total ? Math.round(100 * acertos / total) : 0}%</b>de acertos</div>
   <div class="stat"><b>${fmtTempo(seg)}</b>estudados</div><div class="stat"><b>${pontos}</b>pontos</div>
   <div class="stat"><b>${seq}</b>dias seguidos</div><div class="stat"><b>${fila.length}</b>a sincronizar</div></div>
  <h3>Conquistas</h3><div class="badges">${badges.map(([i, n, ok]) => `<span class="badge ${ok ? '' : 'trava'}">${i}<small>${n}</small></span>`).join('')}</div>
  <h3>Ranking da turma ${esc(aluno.turma)}</h3>` +
    (rk && Array.isArray(rk.lista) && rk.lista.length ? `<ol class="rank">${rk.lista.slice(0, 10).map(a => `<li class="${a.alunoId === aluno.id ? 'eu' : ''}">${esc(a.nome)}<b>${a.pontos} pts</b></li>`).join('')}</ol>
      <p class="muted">Atualizado em ${new Date(rk.em).toLocaleString('pt-BR')}</p>` : '<p class="muted">Sincronize uma vez para ver a turma.</p>') +
    `<button class="btn" data-sync>🔄 Sincronizar agora</button>
  <p class="muted">${ult ? 'Última sincronização: ' + new Date(ult).toLocaleString('pt-BR') : 'Ainda não sincronizou.'}</p>
  <h3>Backup do progresso</h3>
  <p class="muted">Guarde uma cópia do seu progresso ou leve para outro aparelho. O arquivo fica com você.</p>
  <button class="btn sec" data-exportar>⬇️ Exportar backup</button>
  <label class="btn sec" for="importar">⬆️ Importar backup</label>
  <input id="importar" type="file" accept="application/json,.json" hidden>
  <p class="muted">Raiz Offline v1.0.0</p>`;
}

/* ---------- backup ---------- */
async function exportarBackup() {
  const backup = {
    app: 'raiz-offline', versao: 1, exportadoEm: new Date().toISOString(), aluno,
    tentativas: (await db.all('tentativas')).map(({ id, ...t }) => t),
    fila: (await db.all('fila')).map(({ id, ...e }) => e),
    modulos: await db.all('modulos')
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = 'raiz-offline-backup.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  aviso('⬇️ Backup exportado.');
}

const tentativaValida = t => t && typeof t.modulo === 'string' && typeof t.quiz === 'string'
  && Number.isInteger(t.acertos) && Number.isInteger(t.total) && t.total >= 1 && t.acertos >= 0 && t.acertos <= t.total
  && Number.isFinite(t.segundos) && t.segundos >= 0 && Number.isFinite(t.em) && t.em > 0;

async function importarBackup(e) {
  if (e.target.id !== 'importar' || !e.target.files.length) return;
  try {
    const backup = JSON.parse(await e.target.files[0].text());
    if (!backup || backup.app !== 'raiz-offline') throw new Error();
    const existentes = new Set((await db.all('tentativas')).map(t => [t.modulo, t.quiz, t.em, t.acertos, t.total].join('|')));
    let novas = 0;
    for (const t of Array.isArray(backup.tentativas) ? backup.tentativas : []) {
      if (!tentativaValida(t)) continue;
      const chave = [t.modulo, t.quiz, t.em, t.acertos, t.total].join('|');
      if (existentes.has(chave)) continue;
      existentes.add(chave);
      await db.add('tentativas', { modulo: t.modulo, quiz: t.quiz, acertos: t.acertos, total: t.total, segundos: t.segundos, em: t.em });
      novas++;
    }
    const uids = new Set((await db.all('fila')).map(f => f.uid));
    let naFila = 0;
    for (const ev of Array.isArray(backup.fila) ? backup.fila : []) {
      if (!ev || typeof ev.uid !== 'string' || uids.has(ev.uid) || !tentativaValida(ev)) continue;
      uids.add(ev.uid);
      await db.add('fila', { uid: ev.uid, modulo: ev.modulo, quiz: ev.quiz, acertos: ev.acertos, total: ev.total, segundos: ev.segundos, em: ev.em });
      naFila++;
    }
    let modulos = 0;
    for (const m of Array.isArray(backup.modulos) ? backup.modulos : []) {
      if (validarModulo(m)) continue;
      await db.put('modulos', m); modulos++;
    }
    aviso(`⬆️ Backup importado: ${novas} tentativa(s), ${naFila} p/ sincronizar, ${modulos} módulo(s).`);
    status(); rota();
  } catch { aviso('Esse arquivo não é um backup do Raiz Offline.'); }
  e.target.value = '';
}

/* ---------- cliques ---------- */
function clique(e) {
  const d = e.target.closest('button');
  if (!d) return;
  if (d.dataset.baixar) baixar(d.dataset.baixar);
  else if (d.dataset.apagar) { if (confirm('Apagar este módulo do aparelho? Seu progresso é mantido.')) db.del('modulos', d.dataset.apagar).then(rota); }
  else if (d.dataset.op !== undefined) responder(d);
  else if ('prox' in d.dataset) proxima();
  else if (d.dataset.refazer) { const [mid, qid] = d.dataset.refazer.split('/'); iniciarQuiz(mid, qid); }
  else if ('flip' in d.dataset) d.classList.toggle('virado');
  else if ('sync' in d.dataset) sync();
  else if ('exportar' in d.dataset) exportarBackup();
}

iniciar();
