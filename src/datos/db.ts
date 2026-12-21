import Dexie, { type Table } from 'dexie';

/** Qué se apunta en cada serie. */
export type Tipo = 'weight_reps' | 'reps' | 'time';

/** Para qué es el ejercicio: le da su color. null = fuerza (ejercicios de antes de existir). */
export type Categoria = 'fuerza' | 'calentamiento' | 'isometrico';

/** Columnas comunes, con el mismo nombre que en Supabase. */
interface Base {
  id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

/** Columnas solo locales que usa la sincronización. */
export interface Local {
  /** 1 = hay cambios sin subir (número porque IndexedDB no indexa booleanos). */
  dirty: 0 | 1;
  /** Sube con cada edición: si cambia mientras se sube, la fila sigue pendiente. */
  rev: number;
  /** updated_at que tenía la fila en el servidor la última vez que se vio. */
  server_updated_at: string | null;
}

export interface Ejercicio extends Base {
  name: string;
  kind: Tipo;
  rest_seconds: number;
  notes: string;
  category?: Categoria | null;
}

export interface Rutina extends Base {
  name: string;
  exercise_ids: string[];
  sort_order: number;
}

export interface Entreno extends Base {
  routine_id: string | null;
  name: string;
  exercise_ids: string[];
  started_at: string;
  finished_at: string | null;
  notes: string;
}

export interface Serie extends Base {
  workout_id: string;
  exercise_id: string;
  sort_order: number;
  weight: number | null;
  reps: number | null;
  seconds: number | null;
  /** Calentamiento: no cuenta para récords ni volumen. */
  warmup: boolean;
  /** null = planificada, aún sin hacer. */
  done_at: string | null;
}

export type Filas = {
  gym_exercises: Ejercicio;
  gym_routines: Rutina;
  gym_workouts: Entreno;
  gym_sets: Serie;
};
export type NombreTabla = keyof Filas;
export const TABLAS: NombreTabla[] = ['gym_exercises', 'gym_routines', 'gym_workouts', 'gym_sets'];

/** Columnas que existen en el servidor (lo demás no se sube). */
export const COLUMNAS: { [T in NombreTabla]: (keyof Filas[T])[] } = {
  gym_exercises: ['id', 'created_at', 'updated_at', 'deleted_at', 'name', 'kind', 'rest_seconds', 'notes', 'category'],
  gym_routines: ['id', 'created_at', 'updated_at', 'deleted_at', 'name', 'exercise_ids', 'sort_order'],
  gym_workouts: [
    'id', 'created_at', 'updated_at', 'deleted_at',
    'routine_id', 'name', 'exercise_ids', 'started_at', 'finished_at', 'notes',
  ],
  gym_sets: [
    'id', 'created_at', 'updated_at', 'deleted_at',
    'workout_id', 'exercise_id', 'sort_order', 'weight', 'reps', 'seconds', 'warmup', 'done_at',
  ],
};

export class BaseDatos extends Dexie {
  gym_exercises!: Table<Ejercicio & Local, string>;
  gym_routines!: Table<Rutina & Local, string>;
  gym_workouts!: Table<Entreno & Local, string>;
  gym_sets!: Table<Serie & Local, string>;
  /** Cursores de sincronización y otros valores sueltos. */
  meta!: Table<{ clave: string; valor: unknown }, string>;

  constructor(nombre = 'gymnotes') {
    super(nombre);
    this.version(1).stores({
      gym_exercises: 'id, dirty, name',
      gym_routines: 'id, dirty, sort_order',
      gym_workouts: 'id, dirty, started_at, finished_at',
      gym_sets: 'id, dirty, workout_id, exercise_id, [exercise_id+created_at]',
      meta: 'clave',
    });
  }

  tabla<T extends NombreTabla>(nombre: T): Table<Filas[T] & Local, string> {
    return this.table(nombre);
  }
}

export const db = new BaseDatos();
