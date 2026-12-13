// Sincronização: envia a fila de eventos e baixa o ranking da turma.
// Caminhos relativos ("api/..."): funcionam na raiz e sob subpath
// (ex.: GitHub Pages em /raizoffline/), onde caminho absoluto apontaria para fora do app.
import * as db from './db.js';

export async function agendarSync() {
  try {
    if (!('serviceWorker' in navigator)) return;
    const reg = await navigator.serviceWorker.ready;
    if ('sync' in reg) await reg.sync.register('raiz-sync');
  } catch { /* sem Background Sync: o evento "online" cobre */ }
}

export async function sincronizar() {
  if (!navigator.onLine) return { ok: false, motivo: 'offline' };
  const aluno = await db.get('meta', 'aluno');
  if (!aluno) return { ok: false, motivo: 'sem-aluno' };
  const fila = await db.all('fila');
  let enviados = 0;
  try {
    if (fila.length) {
      const r = await fetch('api/sync', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aluno, eventos: fila.map(({ id, ...e }) => e) })
      });
      if (!r.ok) return { ok: false, motivo: 'sem-servidor' }; // fila fica guardada
      enviados = fila.length;
      for (const f of fila) await db.del('fila', f.id);
    }
  } catch { return { ok: false, motivo: 'erro' }; }
  // Ranking é separado: se ele falhar, o que já foi enviado continua enviado,
  // mas não fingimos que sincronizou quando o servidor nem respondeu
  // (é o caso da vitrine no GitHub Pages, que não tem API).
  try {
    const rk = await fetch('api/ranking?turma=' + encodeURIComponent(aluno.turma));
    if (!rk.ok) return { ok: false, motivo: 'sem-servidor', enviados };
    await db.put('meta', { em: Date.now(), lista: await rk.json() }, 'ranking');
  } catch { return { ok: false, motivo: 'erro', enviados }; }
  await db.put('meta', Date.now(), 'ultimaSync');
  return { ok: true, enviados };
}
