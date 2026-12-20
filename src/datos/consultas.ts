import { db, type Ejercicio, type Entreno, type Rutina, type Serie, type Tipo } from './db';

const vivo = <T extends { deleted_at: string | null }>(f: T) => !f.deleted_at;
const porNombre = (a: Ejercicio, b: Ejercicio) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });

/** Serie hecha (no solo planificada). */
export const hecha = (s: Serie) => !!s.done_at;
/** Serie que cuenta para récords y volumen. */
export const efectiva = (s: Serie) => !!s.done_at && !s.warmup;

export const ejercicios = async () => (await db.gym_exercises.filter(vivo).toArray()).sort(porNombre);

export async function mapaEjercicios() {
  const m = new Map<string, Ejercicio>();
  for (const e of await db.gym_exercises.toArray()) m.set(e.id, e);
  return m;
}

export const rutinas = () => db.gym_routines.orderBy('sort_order').filter(vivo).toArray();

/** El entrenamiento sin terminar más reciente. */
export async function entrenoEnCurso(): Promise<Entreno | undefined> {
  const abiertos = await db.gym_workouts.filter((w) => vivo(w) && !w.finished_at).toArray();
  return abiertos.sort((a, b) => b.started_at.localeCompare(a.started_at))[0];
}

/** Todas las series del entreno (también las planificadas). */
export async function seriesDe(workoutId: string): Promise<Serie[]> {
  const s = await db.gym_sets.where('workout_id').equals(workoutId).filter(vivo).toArray();
  return s.sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at));
}

/** Entrenamientos terminados, del más reciente al más antiguo. */
export async function historial(): Promise<Entreno[]> {
  const w = await db.gym_workouts.filter((x) => vivo(x) && !!x.finished_at).toArray();
  return w.sort((a, b) => b.started_at.localeCompare(a.started_at));
}

export interface Sesion {
  entreno: Entreno;
  series: Serie[];
}

/** Sesiones de un ejercicio con series hechas, de la más reciente a la más antigua. */
export async function sesionesDe(exerciseId: string, excluir?: string): Promise<Sesion[]> {
  const series = await db.gym_sets.where('exercise_id').equals(exerciseId).filter((s) => vivo(s) && hecha(s)).toArray();
  const porEntreno = new Map<string, Serie[]>();
  for (const s of series) {
    if (s.workout_id === excluir) continue;
    if (!porEntreno.has(s.workout_id)) porEntreno.set(s.workout_id, []);
    porEntreno.get(s.workout_id)!.push(s);
  }
  const entrenos = await db.gym_workouts.bulkGet([...porEntreno.keys()]);
  const r: Sesion[] = [];
  for (const e of entrenos) {
    if (!e || e.deleted_at) continue;
    r.push({ entreno: e, series: porEntreno.get(e.id)!.sort((a, b) => a.sort_order - b.sort_order) });
  }
  return r.sort((a, b) => b.entreno.started_at.localeCompare(a.entreno.started_at));
}

// ---------- Marcas ----------
/** 1RM estimado (Epley). Con una sola repetición es el propio peso. */
export const unaRM = (s: Pick<Serie, 'weight' | 'reps'>) => {
  const w = s.weight ?? 0;
  const r = s.reps ?? 0;
  if (r <= 0 || w <= 0) return 0;
  return r === 1 ? w : w * (1 + r / 30);
};

/** El número que se compara para decidir qué serie es mejor según el tipo. */
export function valorMarca(tipo: Tipo, s: Pick<Serie, 'weight' | 'reps' | 'seconds'>) {
  if (tipo === 'time') return s.seconds ?? 0;
  if (tipo === 'reps') return s.reps ?? 0;
  return unaRM(s);
}

/** Mejor serie: más 1RM estimado, más reps o más tiempo según el tipo. */
export function mejorSerie(e: Ejercicio, series: Serie[]): Serie | undefined {
  return series
    .filter((s) => !s.warmup)
    .reduce<Serie | undefined>((m, s) => (!m || valorMarca(e.kind, s) > valorMarca(e.kind, m) ? s : m), undefined);
}

export const volumen = (series: Serie[]) =>
  series.filter(efectiva).reduce((t, s) => t + (s.weight ?? 0) * (s.reps ?? 0), 0);

/**
 * Récords de un entreno: ids de las series que superan la mejor marca anterior del
 * ejercicio (solo si ya había historial: la primera vez no cuenta como récord).
 */
export async function recordsDe(entreno: Entreno, series: Serie[], ejercicios: Map<string, Ejercicio>) {
  const r = new Set<string>();
  const porEjercicio = new Map<string, Serie[]>();
  for (const s of series.filter(efectiva)) {
    if (!porEjercicio.has(s.exercise_id)) porEjercicio.set(s.exercise_id, []);
    porEjercicio.get(s.exercise_id)!.push(s);
  }
  for (const [eid, suyas] of porEjercicio) {
    const e = ejercicios.get(eid);
    if (!e) continue;
    const antes = (await sesionesDe(eid, entreno.id)).filter((x) => x.entreno.started_at < entreno.started_at);
    if (antes.length === 0) continue;
    let mejor = Math.max(0, ...antes.flatMap((x) => x.series.filter((s) => !s.warmup)).map((s) => valorMarca(e.kind, s)));
    for (const s of suyas) {
      const v = valorMarca(e.kind, s);
      if (v > mejor) {
        r.add(s.id);
        mejor = v;
      }
    }
  }
  return r;
}

// ---------- Planificación ----------
/**
 * Rotación: la siguiente rutina es la que hace más tiempo que no se hace
 * (las nunca hechas primero, en su orden).
 */
export async function siguienteRutina(): Promise<Rutina | undefined> {
  const lista = (await rutinas()).filter((r) => r.exercise_ids.length > 0);
  if (lista.length === 0) return undefined;
  const ultima = new Map<string, string>();
  for (const w of await db.gym_workouts.filter((w) => vivo(w) && !!w.routine_id).toArray()) {
    const prev = ultima.get(w.routine_id!);
    if (!prev || w.started_at > prev) ultima.set(w.routine_id!, w.started_at);
  }
  return [...lista].sort((a, b) => (ultima.get(a.id) ?? '').localeCompare(ultima.get(b.id) ?? '') || a.sort_order - b.sort_order)[0];
}

/** Última vez que se hizo cada rutina. */
export async function ultimasRutinas() {
  const m = new Map<string, string>();
  for (const w of await db.gym_workouts.filter((w) => vivo(w) && !!w.routine_id && !!w.finished_at).toArray()) {
    const prev = m.get(w.routine_id!);
    if (!prev || w.started_at > prev) m.set(w.routine_id!, w.started_at);
  }
  return m;
}

/** Lunes 00:00 de la semana de `d`. */
export function inicioSemana(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

/** Resumen de la semana actual: días con entreno (0 = lunes), entrenos, series y volumen. */
export async function semana() {
  const desde = inicioSemana().toISOString();
  const ws = (await historial()).filter((w) => w.started_at >= desde);
  const dias = new Set(ws.map((w) => (new Date(w.started_at).getDay() + 6) % 7));
  let series = 0;
  let vol = 0;
  for (const w of ws) {
    const s = (await seriesDe(w.id)).filter(efectiva);
    series += s.length;
    vol += volumen(s);
  }
  return { dias, entrenos: ws.length, series, volumen: vol };
}
