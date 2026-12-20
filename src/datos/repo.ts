import { COLUMNAS, db, TABLAS, type BaseDatos, type Ejercicio, type Entreno, type Filas, type NombreTabla, type Rutina, type Serie, type Tipo } from './db';

/** Se llama después de cada cambio local (la sincronización se engancha aquí). */
let alCambiar: () => void = () => {};
export function avisarCambios(f: () => void) {
  alCambiar = f;
}

const ahora = () => new Date().toISOString();
export const nuevoId = () => crypto.randomUUID();

/** Crea o cambia una fila: queda pendiente de subir. */
export async function guardar<T extends NombreTabla>(
  tabla: T,
  id: string,
  cambios: Partial<Filas[T]>,
  base: BaseDatos = db,
): Promise<void> {
  const t = base.tabla(tabla);
  await base.transaction('rw', t, async () => {
    const actual = await t.get(id);
    const marca = ahora();
    if (actual) {
      await t.put({ ...actual, ...cambios, id, updated_at: marca, dirty: 1, rev: actual.rev + 1 });
    } else {
      await t.put({
        created_at: marca,
        deleted_at: null,
        ...cambios,
        id,
        updated_at: marca,
        dirty: 1,
        rev: 1,
        server_updated_at: null,
      } as never);
    }
  });
  alCambiar();
}

/** Borrado lógico (se sincroniza como un cambio más). */
export const borrar = (tabla: NombreTabla, id: string) => guardar(tabla, id, { deleted_at: ahora() });

/** Deshace un borrado lógico. */
export const restaurar = (tabla: NombreTabla, id: string) => guardar(tabla, id, { deleted_at: null });

// ---------- Ejercicios ----------
export async function crearEjercicio(name: string, kind: Tipo = 'weight_reps', rest_seconds = descansoPorDefecto()) {
  const id = nuevoId();
  await guardar('gym_exercises', id, { name: name.trim(), kind, rest_seconds, notes: '' } satisfies Partial<Ejercicio>);
  return id;
}

// ---------- Rutinas ----------
export async function crearRutina(name: string) {
  const id = nuevoId();
  const n = await db.gym_routines.count();
  await guardar('gym_routines', id, { name: name.trim(), exercise_ids: [], sort_order: n } satisfies Partial<Rutina>);
  return id;
}

// ---------- Entrenamientos ----------
type Valores = Pick<Serie, 'weight' | 'reps' | 'seconds' | 'warmup'>;

/** Las series de la última vez que se hizo el ejercicio (para planificar las de hoy). */
async function ultimaVez(exerciseId: string, excluir?: string): Promise<Valores[]> {
  const series = await db.gym_sets
    .where('exercise_id')
    .equals(exerciseId)
    .filter((s) => !s.deleted_at && !!s.done_at && s.workout_id !== excluir)
    .toArray();
  if (series.length === 0) return [];
  const entrenos = await db.gym_workouts.bulkGet([...new Set(series.map((s) => s.workout_id))]);
  const vivos = entrenos.filter((w) => w && !w.deleted_at).sort((a, b) => b!.started_at.localeCompare(a!.started_at));
  const ultimo = vivos[0];
  if (!ultimo) return [];
  return series
    .filter((s) => s.workout_id === ultimo.id)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((s) => ({ weight: s.weight, reps: s.reps, seconds: s.seconds, warmup: s.warmup === true }));
}

/** Planifica las series de un ejercicio en un entreno: las de la última vez, o una vacía. */
async function planificar(workoutId: string, exerciseId: string, desde = 0) {
  const previas = await ultimaVez(exerciseId, workoutId);
  const plan = previas.length ? previas : [{ weight: null, reps: null, seconds: null, warmup: false }];
  for (const [i, v] of plan.entries()) {
    await guardar('gym_sets', nuevoId(), {
      workout_id: workoutId,
      exercise_id: exerciseId,
      sort_order: desde + i,
      ...v,
      done_at: null,
    } satisfies Partial<Serie>);
  }
}

export async function empezarEntreno(rutina?: Rutina) {
  const id = nuevoId();
  await guardar('gym_workouts', id, {
    routine_id: rutina?.id ?? null,
    name: rutina?.name ?? 'Entreno libre',
    exercise_ids: rutina ? [...rutina.exercise_ids] : [],
    started_at: ahora(),
    finished_at: null,
    notes: '',
  } satisfies Partial<Entreno>);
  for (const e of rutina?.exercise_ids ?? []) await planificar(id, e);
  return id;
}

/** Termina el entreno y descarta las series planificadas que no se hicieron. */
export async function terminarEntreno(id: string) {
  const sinHacer = await db.gym_sets.where('workout_id').equals(id).filter((s) => !s.deleted_at && !s.done_at).toArray();
  for (const s of sinHacer) await borrar('gym_sets', s.id);
  await guardar('gym_workouts', id, { finished_at: ahora() });
}

export async function anadirAEntreno(entreno: Entreno, exerciseId: string) {
  if (entreno.exercise_ids.includes(exerciseId)) return;
  await guardar('gym_workouts', entreno.id, { exercise_ids: [...entreno.exercise_ids, exerciseId] });
  await planificar(entreno.id, exerciseId);
}

/** Quita un ejercicio y sus series. Devuelve una función que lo deshace. */
export async function quitarDeEntreno(entreno: Entreno, exerciseId: string) {
  const suyas = await db.gym_sets
    .where('workout_id')
    .equals(entreno.id)
    .filter((s) => s.exercise_id === exerciseId && !s.deleted_at)
    .toArray();
  const pos = entreno.exercise_ids.indexOf(exerciseId);
  for (const s of suyas) await borrar('gym_sets', s.id);
  await guardar('gym_workouts', entreno.id, { exercise_ids: entreno.exercise_ids.filter((x) => x !== exerciseId) });
  return async () => {
    for (const s of suyas) await guardar('gym_sets', s.id, { deleted_at: null });
    const w = await db.gym_workouts.get(entreno.id);
    if (!w || w.exercise_ids.includes(exerciseId)) return;
    const ids = [...w.exercise_ids];
    ids.splice(pos < 0 ? ids.length : Math.min(pos, ids.length), 0, exerciseId);
    await guardar('gym_workouts', entreno.id, { exercise_ids: ids });
  };
}

export async function moverEnEntreno(entreno: Entreno, exerciseId: string, paso: -1 | 1) {
  const ids = [...entreno.exercise_ids];
  const i = ids.indexOf(exerciseId);
  const j = i + paso;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await guardar('gym_workouts', entreno.id, { exercise_ids: ids });
}

// ---------- Series ----------
/** Añade una serie planificada copiando los valores de la última del ejercicio. */
export async function anadirSerie(workoutId: string, exerciseId: string) {
  const suyas = (
    await db.gym_sets
      .where('workout_id')
      .equals(workoutId)
      .filter((s) => s.exercise_id === exerciseId && !s.deleted_at)
      .toArray()
  ).sort((a, b) => a.sort_order - b.sort_order);
  const ultima = suyas[suyas.length - 1];
  const id = nuevoId();
  await guardar('gym_sets', id, {
    workout_id: workoutId,
    exercise_id: exerciseId,
    sort_order: (ultima?.sort_order ?? -1) + 1,
    weight: ultima?.weight ?? null,
    reps: ultima?.reps ?? null,
    seconds: ultima?.seconds ?? null,
    warmup: false,
    done_at: null,
  } satisfies Partial<Serie>);
  return id;
}

export const marcarSerie = (id: string, hecha: boolean) => guardar('gym_sets', id, { done_at: hecha ? ahora() : null });

// ---------- Ajustes de este dispositivo (no se sincronizan) ----------
export type Apariencia = 'sistema' | 'claro' | 'oscuro';
export interface Ajustes {
  unidad: 'kg' | 'lb';
  descanso: number;
  apariencia: Apariencia;
}
const AJUSTES_POR_DEFECTO: Ajustes = { unidad: 'kg', descanso: 90, apariencia: 'sistema' };

export function leerAjustes(): Ajustes {
  try {
    return { ...AJUSTES_POR_DEFECTO, ...JSON.parse(localStorage.getItem('gymnotes.ajustes') ?? '{}') };
  } catch {
    return AJUSTES_POR_DEFECTO;
  }
}
export function guardarAjustes(a: Partial<Ajustes>) {
  localStorage.setItem('gymnotes.ajustes', JSON.stringify({ ...leerAjustes(), ...a }));
  window.dispatchEvent(new Event('gymnotes:ajustes'));
}
function descansoPorDefecto() {
  return typeof localStorage === 'undefined' ? 90 : leerAjustes().descanso;
}

// ---------- Copia de seguridad ----------
/** Todos los datos (también lo borrado, para que la copia sea fiel) sin columnas locales. */
export async function exportar() {
  const r: Record<string, unknown[]> = {};
  for (const t of TABLAS) {
    r[t] = (await db.tabla(t).toArray()).map((f) =>
      Object.fromEntries((COLUMNAS[t] as string[]).map((c) => [c, (f as unknown as Record<string, unknown>)[c] ?? null])),
    );
  }
  return { app: 'gymnotes', version: 1, exportado: new Date().toISOString(), datos: r };
}

/** Añade o reemplaza filas desde una copia; quedan pendientes de subir. Devuelve cuántas. */
export async function importar(copia: unknown): Promise<number> {
  const c = copia as { app?: string; datos?: Record<string, unknown[]> };
  if (c?.app !== 'gymnotes' || !c.datos) throw new Error('El archivo no es una copia de GymNotes.');
  let n = 0;
  await db.transaction('rw', TABLAS.map((t) => db.tabla(t)), async () => {
    for (const t of TABLAS) {
      const filas = (c.datos![t] ?? []) as Record<string, unknown>[];
      for (const f of filas) {
        if (typeof f.id !== 'string') continue;
        const actual = await db.tabla(t).get(f.id);
        await db.tabla(t).put({
          ...(actual ?? {}),
          ...f,
          dirty: 1,
          rev: (actual?.rev ?? 0) + 1,
          server_updated_at: actual?.server_updated_at ?? null,
        } as never);
        n++;
      }
    }
  });
  alCambiar();
  return n;
}
