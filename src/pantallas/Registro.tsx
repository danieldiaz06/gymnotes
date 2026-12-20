import { useEffect, useState } from 'preact/hooks';
import { db, type Serie } from '../datos/db';
import { seriesDe, sesionesDe } from '../datos/consultas';
import { anadirSerie, borrar, guardar } from '../datos/repo';
import { Cabecera, Icono, Paso, Vacio } from '../ui/componentes';
import { empezarDescanso, prepararSonido } from '../ui/descanso';
import { diaCorto, mmss, serieTexto } from '../ui/formato';
import { ir, useAjustes, useConsulta, useTic } from '../ui/ganchos';

type Valores = Pick<Serie, 'weight' | 'reps' | 'seconds'>;

/** La plantilla común de registro: igual para todos los ejercicios. */
export function Registro({ workoutId, exerciseId }: { workoutId: string; exerciseId: string }) {
  const e = useConsulta(() => db.gym_exercises.get(exerciseId), [exerciseId]);
  const hoy = useConsulta(async () => (await seriesDe(workoutId)).filter((s) => s.exercise_id === exerciseId), [workoutId, exerciseId]);
  const antes = useConsulta(() => sesionesDe(exerciseId, workoutId), [exerciseId, workoutId]);
  const { unidad, pasoPeso } = useAjustes();

  const [v, setV] = useState<Valores>({ weight: 20, reps: 10, seconds: 30 });
  const [editando, setEditando] = useState<string | null>(null);
  const [listo, setListo] = useState(false);

  // Valores iniciales: la última serie de hoy o, si no hay, la primera de la última vez.
  useEffect(() => {
    if (listo || hoy === undefined || antes === undefined) return;
    const base = hoy[hoy.length - 1] ?? antes[0]?.series[0];
    if (base) setV({ weight: base.weight ?? 0, reps: base.reps ?? 0, seconds: base.seconds ?? 0 });
    setListo(true);
  }, [hoy, antes, listo]);

  if (e === undefined || hoy === undefined) return <main class="pantalla" />;
  if (!e) {
    return (
      <main class="pantalla">
        <Cabecera atras={`/entreno/${workoutId}`} />
        <Vacio>Este ejercicio ya no existe.</Vacio>
      </main>
    );
  }

  const valores = (): Valores =>
    e.kind === 'time'
      ? { weight: null, reps: null, seconds: v.seconds }
      : e.kind === 'reps'
        ? { weight: null, reps: v.reps, seconds: null }
        : { weight: v.weight, reps: v.reps, seconds: null };

  const guardarSerie = async () => {
    prepararSonido();
    if (editando) {
      await guardar('gym_sets', editando, valores());
      setEditando(null);
      return;
    }
    await anadirSerie(workoutId, exerciseId, valores());
    empezarDescanso(e.rest_seconds, e.name);
  };

  const editar = (s: Serie) => {
    if (editando === s.id) return setEditando(null);
    setEditando(s.id);
    setV({ weight: s.weight ?? 0, reps: s.reps ?? 0, seconds: s.seconds ?? 0 });
  };

  const ultima = antes?.[0];

  return (
    <main class="pantalla">
      <Cabecera
        atras={`/entreno/${workoutId}`}
        derecha={
          <button class="enlace" onClick={() => ir(`/ejercicio/${exerciseId}`)}>Historial</button>
        }
      />
      <h1 class="titulo">{e.name}</h1>

      <section class="registro">
        {e.kind === 'weight_reps' && (
          <Paso etiqueta={unidad} valor={v.weight ?? 0} paso={pasoPeso} decimales cambiar={(x) => setV({ ...v, weight: x })} />
        )}
        {e.kind !== 'time' && (
          <Paso etiqueta="reps" valor={v.reps ?? 0} paso={1} cambiar={(x) => setV({ ...v, reps: Math.round(x) })} />
        )}
        {e.kind === 'time' && (
          <>
            <Paso etiqueta="tiempo" valor={v.seconds ?? 0} paso={5} formato={mmss} cambiar={(x) => setV({ ...v, seconds: Math.round(x) })} />
            <Cronometro poner={(s) => setV({ ...v, seconds: s })} />
          </>
        )}
        <div class="botones">
          {editando && (
            <button class="boton peligro-texto" onClick={async () => {
              await borrar('gym_sets', editando);
              setEditando(null);
            }}>
              Eliminar
            </button>
          )}
          <button class="boton primario grande" onClick={guardarSerie}>
            {editando ? 'Actualizar serie' : 'Guardar serie'}
          </button>
        </div>
        {!editando && e.rest_seconds > 0 && (
          <p class="nota-descanso"><Icono n="reloj" tam={14} /> Descanso de {mmss(e.rest_seconds)} al guardar</p>
        )}
      </section>

      <section class="grupo">
        <div class="grupo-cab"><h2>Hoy</h2></div>
        <div class="tarjeta">
          {hoy.length === 0 && <Vacio>Aún no hay series.</Vacio>}
          {hoy.map((s, i) => (
            <button key={s.id} class={`fila serie ${editando === s.id ? 'editando' : ''}`} onClick={() => editar(s)}>
              <span class="numero">{i + 1}</span>
              <span class="serie-valor">{serieTexto(s, e.kind, unidad)}</span>
              {editando === s.id && <span class="fila-sub">Editando</span>}
            </button>
          ))}
        </div>
      </section>

      {ultima && (
        <section class="grupo">
          <div class="grupo-cab"><h2>La última vez · {diaCorto(ultima.entreno.started_at)}</h2></div>
          <div class="tarjeta apagada">
            {ultima.series.map((s, i) => (
              <button key={s.id} class="fila serie" onClick={() => setV({ weight: s.weight ?? 0, reps: s.reps ?? 0, seconds: s.seconds ?? 0 })}>
                <span class="numero">{i + 1}</span>
                <span class="serie-valor">{serieTexto(s, e.kind, unidad)}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

/** Para ejercicios de tiempo: cuenta hacia arriba y al parar rellena los segundos. */
function Cronometro({ poner }: { poner: (s: number) => void }) {
  const [desde, setDesde] = useState<number | null>(null);
  useTic(desde ? 200 : 60_000);
  const s = desde ? Math.floor((Date.now() - desde) / 1000) : 0;
  return (
    <button class={`boton ancho cronometro ${desde ? 'activo' : ''}`} onClick={() => {
      prepararSonido();
      if (desde) {
        poner(s);
        setDesde(null);
      } else setDesde(Date.now());
    }}>
      {desde ? `Parar · ${mmss(s)}` : 'Cronometrar'}
    </button>
  );
}
