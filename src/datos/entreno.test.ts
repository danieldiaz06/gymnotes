import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, TABLAS } from './db';
import { mapaEjercicios, recordsDe, seriesDe, siguienteRutina } from './consultas';
import { anadirSerie, crearEjercicio, crearRutina, empezarEntreno, guardar, marcarSerie, quitarDeEntreno, terminarEntreno } from './repo';

beforeEach(async () => {
  for (const t of TABLAS) await db.tabla(t).clear();
});

async function rutina(nombre: string, ejercicios: string[]) {
  const id = await crearRutina(nombre);
  await guardar('gym_routines', id, { exercise_ids: ejercicios });
  return (await db.gym_routines.get(id))!;
}

/** Hace un entreno: rellena cada serie planificada con `valores` y la marca. */
async function entrenar(r: Awaited<ReturnType<typeof rutina>>, valores: { weight: number; reps: number }[]) {
  const w = await empezarEntreno(r);
  const series = await seriesDe(w);
  for (const [i, s] of series.entries()) {
    await guardar('gym_sets', s.id, valores[i] ?? valores[valores.length - 1]);
    await marcarSerie(s.id, true);
  }
  await terminarEntreno(w);
  return w;
}

describe('entreno', () => {
  it('la primera vez planifica una serie vacía y después copia la última vez', async () => {
    const press = await crearEjercicio('Press banca');
    const r = await rutina('Empuje', [press]);

    const w1 = await empezarEntreno(r);
    let s = await seriesDe(w1);
    expect(s).toHaveLength(1);
    expect(s[0].done_at).toBeNull();
    await guardar('gym_sets', s[0].id, { weight: 60, reps: 8 });
    await marcarSerie(s[0].id, true);
    await anadirSerie(w1, press);
    s = await seriesDe(w1);
    expect(s[1]).toMatchObject({ weight: 60, reps: 8, done_at: null });
    await marcarSerie(s[1].id, true);
    await terminarEntreno(w1);

    const w2 = await empezarEntreno(r);
    s = await seriesDe(w2);
    expect(s.map((x) => [x.weight, x.reps, x.done_at])).toEqual([[60, 8, null], [60, 8, null]]);
  });

  it('al terminar se descartan las series sin marcar', async () => {
    const press = await crearEjercicio('Press banca');
    const r = await rutina('Empuje', [press]);
    const w = await empezarEntreno(r);
    const [s] = await seriesDe(w);
    await anadirSerie(w, press);
    await marcarSerie(s.id, true);
    await terminarEntreno(w);
    expect(await seriesDe(w)).toHaveLength(1);
  });

  it('la rotación propone la rutina que hace más que no se hace', async () => {
    const e = await crearEjercicio('Sentadilla');
    const a = await rutina('A', [e]);
    const b = await rutina('B', [e]);
    expect((await siguienteRutina())?.name).toBe('A');
    await entrenar(a, [{ weight: 100, reps: 5 }]);
    expect((await siguienteRutina())?.name).toBe('B');
    await entrenar(b, [{ weight: 100, reps: 5 }]);
    expect((await siguienteRutina())?.name).toBe('A');
  });

  it('marca récord solo al superar la mejor marca anterior, sin contar calentamientos', async () => {
    const e = await crearEjercicio('Peso muerto');
    const r = await rutina('Tirón', [e]);
    const w1 = await entrenar(r, [{ weight: 100, reps: 5 }]);
    const mapa = await mapaEjercicios();
    // La primera vez no hay récords.
    expect((await recordsDe((await db.gym_workouts.get(w1))!, await seriesDe(w1), mapa)).size).toBe(0);

    await new Promise((f) => setTimeout(f, 5));
    const w2 = await empezarEntreno(r);
    const [s] = await seriesDe(w2);
    const cal = await anadirSerie(w2, e);
    await guardar('gym_sets', cal, { weight: 200, reps: 5, warmup: true });
    await marcarSerie(cal, true);
    await guardar('gym_sets', s.id, { weight: 105, reps: 5 });
    await marcarSerie(s.id, true);
    const rec = await recordsDe((await db.gym_workouts.get(w2))!, await seriesDe(w2), mapa);
    expect([...rec]).toEqual([s.id]);
  });

  it('quitar un ejercicio se puede deshacer y vuelve a su sitio', async () => {
    const a = await crearEjercicio('A');
    const b = await crearEjercicio('B');
    const c = await crearEjercicio('C');
    const w = await empezarEntreno(await rutina('R', [a, b, c]));
    const deshacer = await quitarDeEntreno((await db.gym_workouts.get(w))!, b);
    expect((await db.gym_workouts.get(w))!.exercise_ids).toEqual([a, c]);
    expect((await seriesDe(w)).some((s) => s.exercise_id === b)).toBe(false);
    await deshacer();
    expect((await db.gym_workouts.get(w))!.exercise_ids).toEqual([a, b, c]);
    expect((await seriesDe(w)).filter((s) => s.exercise_id === b)).toHaveLength(1);
  });
});
