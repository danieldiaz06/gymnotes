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
  return id;
}

export const terminarEntreno = (id: string) => guardar('gym_workouts', id, { finished_at: ahora() });

export async function anadirAEntreno(entreno: Entreno, exerciseId: string) {
  if (entreno.exercise_ids.includes(exerciseId)) return;
  await guardar('gym_workouts', entreno.id, { exercise_ids: [...entreno.exercise_ids, exerciseId] });
}

// ---------- Series ----------
export async function anadirSerie(workoutId: string, exerciseId: string, v: Pick<Serie, 'weight' | 'reps' | 'seconds'>) {
  const id = nuevoId();
  const previas = await db.gym_sets
    .where('workout_id')
    .equals(workoutId)
    .filter((s) => s.exercise_id === exerciseId && !s.deleted_at)
    .count();
  await guardar('gym_sets', id, {
    workout_id: workoutId,
    exercise_id: exerciseId,
    sort_order: previas,
    ...v,
    done_at: ahora(),
  } satisfies Partial<Serie>);
  return id;
}

// ---------- Ajustes de este dispositivo (no se sincronizan) ----------
export type Apariencia = 'sistema' | 'claro' | 'oscuro';
export interface Ajustes {
  unidad: 'kg' | 'lb';
  descanso: number;
  apariencia: Apariencia;
  pasoPeso: number;
}
const AJUSTES_POR_DEFECTO: Ajustes = { unidad: 'kg', descanso: 90, apariencia: 'sistema', pasoPeso: 2.5 };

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
