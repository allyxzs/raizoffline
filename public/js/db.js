// Banco local (IndexedDB) com uma API mínima.
// modulos: conteúdo baixado | tentativas: histórico de quizzes | fila: eventos a sincronizar | meta: aluno, ranking...
const NOME = 'raiz-offline';
let _db;

export function abrir() {
  if (_db) return Promise.resolve(_db);
  return new Promise((ok, erro) => {
    const r = indexedDB.open(NOME, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('modulos', { keyPath: 'id' });
      d.createObjectStore('tentativas', { keyPath: 'id', autoIncrement: true });
      d.createObjectStore('fila', { keyPath: 'id', autoIncrement: true });
      d.createObjectStore('meta');
    };
    r.onsuccess = () => { _db = r.result; ok(_db); };
    r.onerror = () => erro(r.error);
  });
}

async function tx(loja, modo, fn) {
  const d = await abrir();
  return new Promise((ok, erro) => {
    const t = d.transaction(loja, modo), rq = fn(t.objectStore(loja));
    t.oncomplete = () => ok(rq && rq.result);
    t.onerror = () => erro(t.error);
  });
}

export const get = (l, k) => tx(l, 'readonly', o => o.get(k));
export const all = l => tx(l, 'readonly', o => o.getAll());
export const put = (l, v, k) => tx(l, 'readwrite', o => o.put(v, k));
export const add = (l, v) => tx(l, 'readwrite', o => o.add(v));
export const del = (l, k) => tx(l, 'readwrite', o => o.delete(k));
