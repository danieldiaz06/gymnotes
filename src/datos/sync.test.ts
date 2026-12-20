import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { BaseDatos, type NombreTabla } from './db';
import { guardar } from './repo';
import { MotorSync, SinConexion, mismoInstante, type Remoto } from './sync';

type Fila = Record<string, unknown> & { id: string; updated_at: string };

/** Servidor en memoria que imita a Supabase: pone updated_at y gana el último que escribe. */
class ServidorFalso implements Remoto {
  tablas = new Map<string, Map<string, Fila>>();
  reloj = 0;
  caido = false;
  private t(n: string) {
    if (!this.tablas.has(n)) this.tablas.set(n, new Map());
    return this.tablas.get(n)!;
  }
  private marca() {
    this.reloj += 1;
    return new Date(Date.UTC(2026, 11, 20, 10, 0, 0, this.reloj)).toISOString();
  }
  async descargar(tabla: NombreTabla, desde: string | null, limite: number) {
    if (this.caido) throw new SinConexion('caído');
    return [...this.t(tabla).values()]
      .filter((f) => !desde || f.updated_at > desde)
      .sort((a, b) => a.updated_at.localeCompare(b.updated_at))
      .slice(0, limite);
  }
  async subir(tabla: NombreTabla, filas: Record<string, unknown>[]) {
    if (this.caido) throw new SinConexion('caído');
    return filas.map((f) => {
      const g = { ...this.t(tabla).get(f.id as string), ...f, updated_at: this.marca() } as Fila;
      this.t(tabla).set(g.id, g);
      return g;
    });
  }
  /** Otro dispositivo cambia una fila directamente en el servidor. */
  editar(tabla: string, id: string, cambios: Record<string, unknown>) {
    const g = { ...this.t(tabla).get(id), ...cambios, id, updated_at: this.marca() } as Fila;
    this.t(tabla).set(id, g);
  }
}

let n = 0;
let db: BaseDatos;
let servidor: ServidorFalso;
let motor: MotorSync;

beforeEach(() => {
  db = new BaseDatos(`prueba-${n++}`);
  servidor = new ServidorFalso();
  motor = new MotorSync(db, servidor, 2);
});

describe('MotorSync', () => {
  it('sube lo creado sin conexión y queda al día', async () => {
    await guardar('gym_exercises', 'e1', { name: 'Sentadilla', kind: 'weight_reps', rest_seconds: 120, notes: '' }, db);
    expect(await motor.pendientes()).toBe(1);
    await motor.sincronizar();
    expect(motor.estado).toBe('alDia');
    expect(servidor.tablas.get('gym_exercises')!.get('e1')!.name).toBe('Sentadilla');
    expect((await db.gym_exercises.get('e1'))!.dirty).toBe(0);
  });

  it('baja los cambios de otro dispositivo, en varias páginas', async () => {
    for (const id of ['a', 'b', 'c']) servidor.editar('gym_exercises', id, { name: id, kind: 'reps', rest_seconds: 60, notes: '' });
    await motor.sincronizar();
    expect(await db.gym_exercises.count()).toBe(3);
    servidor.editar('gym_exercises', 'b', { name: 'B cambiado' });
    await motor.sincronizar();
    expect((await db.gym_exercises.get('b'))!.name).toBe('B cambiado');
  });

  it('un cambio local pendiente no se pisa al bajar y gana al subir', async () => {
    servidor.editar('gym_sets', 's1', { reps: 5 });
    await motor.sincronizar();
    await guardar('gym_sets', 's1', { reps: 8 }, db);
    servidor.editar('gym_sets', 's1', { reps: 6 });
    await motor.sincronizar();
    expect((await db.gym_sets.get('s1'))!.reps).toBe(8);
    expect(servidor.tablas.get('gym_sets')!.get('s1')!.reps).toBe(8);
  });

  it('sin conexión conserva lo pendiente y lo sube al volver', async () => {
    servidor.caido = true;
    await guardar('gym_routines', 'r1', { name: 'Pierna', exercise_ids: ['e1'], sort_order: 0 }, db);
    await motor.sincronizar();
    expect(motor.estado).toBe('sinConexion');
    expect(await motor.pendientes()).toBe(1);
    servidor.caido = false;
    await motor.sincronizar();
    expect(motor.estado).toBe('alDia');
    expect(servidor.tablas.get('gym_routines')!.get('r1')!.exercise_ids).toEqual(['e1']);
  });

  it('el borrado es lógico y viaja como un cambio', async () => {
    await guardar('gym_workouts', 'w1', { name: 'Empuje' }, db);
    await motor.sincronizar();
    await guardar('gym_workouts', 'w1', { deleted_at: '2026-12-20T11:00:00.000Z' }, db);
    await motor.sincronizar();
    expect(servidor.tablas.get('gym_workouts')!.get('w1')!.deleted_at).toBe('2026-12-20T11:00:00.000Z');
  });

  it('no sube columnas que solo existen en local', async () => {
    await guardar('gym_exercises', 'e2', { name: 'Remo' }, db);
    await motor.sincronizar();
    const f = servidor.tablas.get('gym_exercises')!.get('e2')!;
    expect(f).not.toHaveProperty('dirty');
    expect(f).not.toHaveProperty('rev');
  });
});

describe('mismoInstante', () => {
  it('ignora la precisión y la forma de la zona', () => {
    expect(mismoInstante('2026-12-20T10:00:00.123+00:00', '2026-12-20T10:00:00.123000Z')).toBe(true);
    expect(mismoInstante('2026-12-20T10:00:00.123456+00:00', '2026-12-20T10:00:00.123Z')).toBe(false);
  });
});
