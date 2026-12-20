import { db, type Ejercicio, type Entreno, type Serie } from './db';

const vivo = <T extends { deleted_at: string | null }>(f: T) => !f.deleted_at;
const porNombre = (a: Ejercicio, b: Ejercicio) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });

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

/** Todas las sesiones de un ejercicio, de la más reciente a la más antigua. */
export async function sesionesDe(exerciseId: string, excluir?: string): Promise<Sesion[]> {
  const series = await db.gym_sets.where('exercise_id').equals(exerciseId).filter(vivo).toArray();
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

/** Mejor marca: más peso (y sus reps), más reps o más tiempo según el tipo. */
export function mejorSerie(e: Ejercicio, series: Serie[]): Serie | undefined {
  const valor = (s: Serie) =>
    e.kind === 'time' ? (s.seconds ?? 0) : e.kind === 'reps' ? (s.reps ?? 0) : (s.weight ?? 0) * 1000 + (s.reps ?? 0);
  return series.reduce<Serie | undefined>((m, s) => (!m || valor(s) > valor(m) ? s : m), undefined);
}

/** 1RM estimado (Epley), solo para peso y repeticiones. */
export const unaRM = (s: Serie) => ((s.weight ?? 0) * (1 + (s.reps ?? 0) / 30));
