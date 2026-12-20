import { liveQuery } from 'dexie';
import { useEffect, useState } from 'preact/hooks';
import { leerAjustes, type Ajustes } from '../datos/repo';

/** Consulta a IndexedDB que se repinta sola cuando cambian los datos. */
export function useConsulta<T>(f: () => Promise<T> | T, deps: unknown[] = []): T | undefined {
  const [v, setV] = useState<T>();
  useEffect(() => {
    const sub = liveQuery(f).subscribe({ next: setV, error: (e) => console.error(e) });
    return () => sub.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return v;
}

/** Ruta del hash: "#/entreno/abc" → ["entreno", "abc"]. */
export function useRuta(): string[] {
  const leer = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const [r, setR] = useState(leer);
  useEffect(() => {
    const f = () => setR(leer());
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return r;
}

export const ir = (ruta: string) => {
  location.hash = ruta;
};

export function useAjustes(): Ajustes {
  const [a, setA] = useState(leerAjustes);
  useEffect(() => {
    const f = () => setA(leerAjustes());
    window.addEventListener('gymnotes:ajustes', f);
    return () => window.removeEventListener('gymnotes:ajustes', f);
  }, []);
  return a;
}

/** Repinta cada `ms` (relojes en pantalla). */
export function useTic(ms = 1000) {
  const [, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}
