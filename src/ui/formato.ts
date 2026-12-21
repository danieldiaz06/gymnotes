import type { Categoria, Ejercicio, Serie, Tipo } from '../datos/db';

export function mmss(segundos: number) {
  const s = Math.max(0, Math.round(segundos));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export function duracion(desde: string, hasta?: string | null) {
  const min = Math.max(0, Math.round(((hasta ? Date.parse(hasta) : Date.now()) - Date.parse(desde)) / 60000));
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
}

export const numero = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '').replace('.', ','));

/** «60 kg × 8», «12 reps», «1:30». */
export function serieTexto(s: Pick<Serie, 'weight' | 'reps' | 'seconds'>, tipo: Tipo, unidad: string) {
  if (tipo === 'time') return mmss(s.seconds ?? 0);
  if (tipo === 'reps') return `${s.reps ?? 0} reps`;
  return `${numero(s.weight ?? 0)} ${unidad} × ${s.reps ?? 0}`;
}

/** Resumen de varias series: «3 × 8 · 60 kg» si son iguales, o la lista. */
export function resumen(todas: Serie[], tipo: Tipo, unidad: string) {
  const series = todas.filter((s) => s.done_at && !s.warmup);
  if (series.length === 0) return 'Sin series';
  const textos = series.map((s) => serieTexto(s, tipo, unidad));
  if (textos.every((t) => t === textos[0]) && series.length > 1) {
    const s = series[0];
    if (tipo === 'weight_reps') return `${series.length} × ${s.reps ?? 0} · ${numero(s.weight ?? 0)} ${unidad}`;
    return `${series.length} × ${textos[0]}`;
  }
  return textos.join(' · ');
}

const fmtDia = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtCorto = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' });
const fmtMes = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' });
const fmtHora = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });

const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const dia = (iso: string) => mayus(fmtDia.format(new Date(iso)));
export const diaCorto = (iso: string) => fmtCorto.format(new Date(iso)).replace('.', '');
export const mes = (iso: string) => mayus(fmtMes.format(new Date(iso)));
export const hora = (iso: string) => fmtHora.format(new Date(iso));

export const NOMBRE_TIPO: Record<Tipo, string> = {
  weight_reps: 'Peso y repeticiones',
  reps: 'Solo repeticiones',
  time: 'Tiempo',
};

export const NOMBRE_CATEGORIA: Record<Categoria, string> = {
  fuerza: 'Fuerza',
  calentamiento: 'Calentamiento',
  isometrico: 'Isométrico',
};
export const categoria = (e: Pick<Ejercicio, 'category'> | undefined | null): Categoria => e?.category ?? 'fuerza';

/** «hoy», «ayer», «hace 3 días», «hace 2 semanas». */
export function hace(iso: string) {
  const d0 = new Date();
  d0.setHours(0, 0, 0, 0);
  const d1 = new Date(iso);
  d1.setHours(0, 0, 0, 0);
  const dias = Math.round((d0.getTime() - d1.getTime()) / 864e5);
  if (dias <= 0) return 'hoy';
  if (dias === 1) return 'ayer';
  if (dias < 14) return `hace ${dias} días`;
  if (dias < 60) return `hace ${Math.floor(dias / 7)} semanas`;
  return `hace ${Math.floor(dias / 30)} meses`;
}
