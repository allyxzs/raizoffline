// Regras puras do Raiz Offline (sem DOM/IndexedDB): testáveis no Node e no navegador.

export function fmtTempo(s) {
  s = Math.max(0, Math.round(s || 0));
  if (s < 60) return s + ' s';
  const min = Math.floor(s / 60);
  if (min < 60) return min + ' min';
  const h = Math.floor(min / 60), resto = min % 60;
  return resto ? `${h} h ${resto} min` : `${h} h`;
}

const dia = ts => new Date(ts).toLocaleDateString('sv'); // AAAA-MM-DD local

// Dias seguidos estudando, contando hoje ou ontem como ponto de partida.
export function sequencia(ts, agora = Date.now()) {
  const dias = new Set(ts.map(t => dia(t.em)));
  const d = new Date(agora);
  let n = 0;
  if (!dias.has(dia(d))) d.setDate(d.getDate() - 1);
  while (dias.has(dia(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

// Missões diárias offline: a missão do dia é determinística (mesma para todo
// mundo na mesma data) e o progresso vem só das tentativas de hoje.
export const MISSOES = [
  { id: 'quiz1', icone: '🎯', texto: 'Complete 1 quiz hoje', meta: 1, medida: ts => ts.length },
  { id: 'acertos4', icone: '🌟', texto: 'Acerte 4 questões hoje', meta: 4, medida: ts => ts.reduce((s, t) => s + t.acertos, 0) },
  { id: 'quiz2', icone: '🌿', texto: 'Complete 2 quizzes hoje', meta: 2, medida: ts => ts.length },
  { id: 'tempo3', icone: '⏳', texto: 'Estude 3 minutos hoje', meta: 180, medida: ts => ts.reduce((s, t) => s + t.segundos, 0) },
  { id: 'acertos6', icone: '🏆', texto: 'Acerte 6 questões hoje', meta: 6, medida: ts => ts.reduce((s, t) => s + t.acertos, 0) }
];

export function missaoDoDia(tentativas, agora = Date.now()) {
  const hoje = dia(agora);
  const seed = Number(hoje.replaceAll('-', ''));
  const missao = MISSOES[seed % MISSOES.length];
  const deHoje = tentativas.filter(t => dia(t.em) === hoje);
  const progresso = Math.min(missao.meta, missao.medida(deHoje));
  return { ...missao, progresso, concluida: progresso >= missao.meta };
}

// Valida o formato de um módulo baixado antes de guardar no aparelho.
// Retorna null se estiver tudo certo, ou uma descrição do problema.
export function validarModulo(m, idEsperado) {
  if (!m || typeof m !== 'object') return 'conteúdo não é um objeto';
  if (typeof m.id !== 'string' || !m.id) return 'módulo sem id';
  if (idEsperado && m.id !== idEsperado) return `id "${m.id}" não bate com o catálogo ("${idEsperado}")`;
  if (typeof m.titulo !== 'string' || !m.titulo) return 'módulo sem título';
  if (!Array.isArray(m.leituras) || !Array.isArray(m.quizzes)) return 'leituras/quizzes ausentes';
  for (const l of m.leituras) {
    if (!l || typeof l.id !== 'string' || typeof l.titulo !== 'string') return 'leitura malformada';
    if (!Array.isArray(l.texto) || !l.texto.every(p => typeof p === 'string')) return `leitura ${l.id} sem texto`;
    if (!Array.isArray(l.flashcards) || !l.flashcards.every(f => Array.isArray(f) && f.length === 2)) {
      return `leitura ${l.id} com flashcards malformados`;
    }
  }
  for (const q of m.quizzes) {
    if (!q || typeof q.id !== 'string' || typeof q.titulo !== 'string') return 'quiz malformado';
    if (!Array.isArray(q.questoes) || !q.questoes.length) return `quiz ${q.id} sem questões`;
    for (const p of q.questoes) {
      if (!p || typeof p.p !== 'string' || typeof p.e !== 'string') return `questão malformada no quiz ${q.id}`;
      if (p.tipo === 'mc') {
        if (!Array.isArray(p.o) || p.o.length < 2) return `questão de múltipla escolha sem opções no quiz ${q.id}`;
        if (!Number.isInteger(p.c) || p.c < 0 || p.c >= p.o.length) return `resposta certa fora das opções no quiz ${q.id}`;
      } else if (p.tipo === 'vf') {
        if (typeof p.c !== 'boolean') return `verdadeiro/falso sem resposta booleana no quiz ${q.id}`;
      } else return `tipo de questão desconhecido "${p.tipo}" no quiz ${q.id}`;
    }
  }
  return null;
}
