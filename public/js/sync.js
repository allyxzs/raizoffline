// Sincronização: envia a fila de eventos e baixa o ranking da turma.
import * as db from './db.js';

export async function agendarSync() {
  try {
    const reg = await navigator.serviceWorker.ready;
    if ('sync' in reg) await reg.sync.register('raiz-sync');
  } catch { /* sem Background Sync: o evento "online" cobre */ }
}

export async function sincronizar() {
  if (!navigator.onLine) return { ok: false, motivo: 'offline' };
  const aluno = await db.get('meta', 'aluno');
  if (!aluno) return { ok: false, motivo: 'sem-aluno' };
  const fila = await db.all('fila');
  try {
    if (fila.length) {
      const r = await fetch('/api/sync', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aluno, eventos: fila.map(({ id, ...e }) => e) })
      });
      if (!r.ok) throw new Error('falha');
      for (const f of fila) await db.del('fila', f.id);
    }
    const rk = await fetch('/api/ranking?turma=' + encodeURIComponent(aluno.turma));
    if (rk.ok) await db.put('meta', { em: Date.now(), lista: await rk.json() }, 'ranking');
    await db.put('meta', Date.now(), 'ultimaSync');
    return { ok: true, enviados: fila.length };
  } catch { return { ok: false, motivo: 'erro' }; }
}
