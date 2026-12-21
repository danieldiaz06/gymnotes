import { useEffect, useRef, useState } from 'preact/hooks';
import { db, type Ejercicio, type Entreno as TEntreno, type Serie } from '../datos/db';
import { hecha, mapaEjercicios, recordsDe, seriesDe, sesionesDe, volumen } from '../datos/consultas';
import {
  anadirAEntreno, anadirSerie, borrar, guardar, marcarSerie, moverEnEntreno, quitarDeEntreno, restaurar, terminarEntreno,
} from '../datos/repo';
import { avisar, Cabecera, confirmar, Hoja, Icono, Vacio } from '../ui/componentes';
import { empezarDescanso, pararDescanso, prepararSonido } from '../ui/descanso';
import { categoria, dia, duracion, hora, mmss, NOMBRE_CATEGORIA, numero, serieTexto } from '../ui/formato';
import { ir, useAjustes, useConsulta, useTic } from '../ui/ganchos';
import { SelectorEjercicio } from './Selector';

interface Datos {
  w: TEntreno | null;
  series: Serie[];
  ejercicios: Map<string, Ejercicio>;
  /** Series de la última vez de cada ejercicio, para la columna «Anterior». */
  anteriores: Map<string, Serie[]>;
  records: Set<string>;
}

async function cargar(id: string): Promise<Datos> {
  const w = (await db.gym_workouts.get(id)) ?? null;
  const ejercicios = await mapaEjercicios();
  if (!w || w.deleted_at) return { w: null, series: [], ejercicios, anteriores: new Map(), records: new Set() };
  const series = await seriesDe(id);
  const anteriores = new Map<string, Serie[]>();
  for (const eid of new Set([...w.exercise_ids, ...series.map((s) => s.exercise_id)])) {
    const previa = (await sesionesDe(eid, id)).find((x) => x.entreno.started_at < w.started_at);
    if (previa) anteriores.set(eid, previa.series);
  }
  return { w, series, ejercicios, anteriores, records: await recordsDe(w, series, ejercicios) };
}

/** Mantiene la pantalla encendida mientras se entrena. */
function usePantallaEncendida(activa: boolean) {
  useEffect(() => {
    if (!activa || !('wakeLock' in navigator)) return;
    let candado: WakeLockSentinel | null = null;
    const pedir = () => {
      if (document.visibilityState === 'visible') {
        navigator.wakeLock.request('screen').then((c) => (candado = c)).catch(() => {});
      }
    };
    pedir();
    document.addEventListener('visibilitychange', pedir);
    return () => {
      document.removeEventListener('visibilitychange', pedir);
      void candado?.release();
    };
  }, [activa]);
}

const reloj = (desde: string) => {
  const s = Math.max(0, Math.floor((Date.now() - Date.parse(desde)) / 1000));
  const h = Math.floor(s / 3600);
  return h > 0 ? `${h}:${mmss(s % 3600).padStart(5, '0')}` : mmss(s);
};

export function Entreno({ id }: { id: string }) {
  const d = useConsulta(() => cargar(id), [id]);
  const { unidad } = useAjustes();
  const [elegir, setElegir] = useState(false);
  const [opcionesEj, setOpcionesEj] = useState<string | null>(null);
  const [opcionesSerie, setOpcionesSerie] = useState<Serie | null>(null);
  const [resumen, setResumen] = useState<{ duracion: string; series: number; volumen: number; records: string[] } | null>(null);
  const w = d?.w;
  const terminado = !!w?.finished_at;
  useTic(w && !terminado ? 1000 : 60_000);
  usePantallaEncendida(!!w && !terminado);

  if (!d) return <main class="pantalla" />;
  if (!w) {
    return (
      <main class="pantalla">
        <Cabecera atras="/" />
        <Vacio>Este entrenamiento ya no existe.</Vacio>
      </main>
    );
  }

  const { series, ejercicios, anteriores, records } = d;
  const ids = [...w.exercise_ids, ...series.map((s) => s.exercise_id).filter((x) => !w.exercise_ids.includes(x))]
    .filter((x, i, a) => a.indexOf(x) === i);
  const hechas = series.filter(hecha);
  const vol = volumen(series);
  // La serie que toca: la primera sin hacer, en el orden de los ejercicios.
  const actual = terminado
    ? undefined
    : ids.flatMap((eid) => series.filter((s) => s.exercise_id === eid)).find((s) => !s.done_at)?.id;

  const terminar = async () => {
    if (hechas.length === 0) {
      if (!(await confirmar('No has marcado ninguna serie. ¿Descartar este entreno?', 'Descartar'))) return;
      await borrar('gym_workouts', id);
      pararDescanso();
      return ir('/');
    }
    const faltan = series.length - hechas.length;
    if (faltan > 0 && !(await confirmar(
      `${faltan === 1 ? 'Queda 1 serie sin marcar; se descartará' : `Quedan ${faltan} series sin marcar; se descartarán`}.`,
      'Terminar',
    ))) return;
    await terminarEntreno(id);
    pararDescanso();
    const nombres = [...new Set(series.filter((s) => records.has(s.id)).map((s) => ejercicios.get(s.exercise_id)?.name ?? ''))];
    setResumen({ duracion: duracion(w.started_at), series: hechas.filter((s) => !s.warmup).length, volumen: vol, records: nombres });
  };

  const ejOpciones = opcionesEj ? ejercicios.get(opcionesEj) : undefined;

  return (
    <main class="pantalla">
      <Cabecera
        atras={terminado ? '/historial' : '/'}
        titulo={terminado ? undefined : reloj(w.started_at)}
        derecha={
          terminado ? (
            <button class="enlace" onClick={() => guardar('gym_workouts', id, { finished_at: null })}>Reabrir</button>
          ) : (
            <button class="boton primario pequeno" onClick={terminar}>Terminar</button>
          )
        }
      />
      <input class="titulo-editable" value={w.name} aria-label="Nombre del entreno"
        onChange={(e) => guardar('gym_workouts', id, { name: (e.target as HTMLInputElement).value.trim() || w.name })} />
      <p class="subtitulo">
        {dia(w.started_at)} · {hora(w.started_at)}
        {terminado && ` · ${duracion(w.started_at, w.finished_at)}`}
      </p>

      {series.length > 0 && (
        <div class="progreso">
          <div class="progreso-barra"><div style={{ transform: `scaleX(${hechas.length / series.length})` }} /></div>
          <div class="progreso-texto">
            <span>{hechas.length} de {series.length} series</span>
            {vol > 0 && <span>{numero(Math.round(vol))} {unidad}</span>}
          </div>
        </div>
      )}

      {ids.length === 0 && <Vacio>Añade el primer ejercicio para empezar.</Vacio>}
      {ids.map((eid) => (
        <TarjetaEjercicio
          key={eid}
          e={ejercicios.get(eid)}
          eid={eid}
          series={series.filter((s) => s.exercise_id === eid)}
          anteriores={anteriores.get(eid) ?? []}
          records={records}
          unidad={unidad}
          workoutId={id}
          opciones={() => setOpcionesEj(eid)}
          opcionesSerie={setOpcionesSerie}
          actual={actual}
        />
      ))}

      <button class="boton ancho con-icono" onClick={() => setElegir(true)}>
        <Icono n="mas" tam={18} /> Añadir ejercicio
      </button>

      <textarea class="campo notas notas-entreno" rows={2} placeholder="Notas del entreno (cómo te has sentido, molestias…)"
        value={w.notes} aria-label="Notas del entreno"
        onChange={(e) => guardar('gym_workouts', id, { notes: (e.target as HTMLTextAreaElement).value })} />

      {!terminado && (
        <>
          <button class="boton primario ancho" onClick={terminar}>Terminar entreno</button>
          <button class="enlace centrado peligro-texto" onClick={async () => {
            if (await confirmar('Se descartará este entreno con todas sus series.', 'Descartar')) {
              await borrar('gym_workouts', id);
              pararDescanso();
              ir('/');
            }
          }}>
            Descartar entreno
          </button>
        </>
      )}
      {terminado && (
        <button class="enlace centrado peligro-texto" onClick={async () => {
          if (await confirmar('Se eliminará este entreno con todas sus series.')) {
            await borrar('gym_workouts', id);
            ir('/historial');
          }
        }}>
          Eliminar entreno
        </button>
      )}

      <SelectorEjercicio abierta={elegir} cerrar={() => setElegir(false)} excluir={ids}
        elegir={(eid) => anadirAEntreno(w, eid)} />

      <Hoja abierta={!!opcionesEj} cerrar={() => setOpcionesEj(null)} titulo={ejOpciones?.name ?? 'Ejercicio'}>
        <div class="lista-hoja">
          <button onClick={() => { const e = opcionesEj; setOpcionesEj(null); ir(`/ejercicio/${e}`); }}>
            Historial y progreso
          </button>
          {ids.indexOf(opcionesEj ?? '') > 0 && (
            <button onClick={() => moverEnEntreno(w, opcionesEj!, -1)}>Subir</button>
          )}
          {opcionesEj && ids.indexOf(opcionesEj) < ids.length - 1 && w.exercise_ids.includes(opcionesEj) && (
            <button onClick={() => moverEnEntreno(w, opcionesEj!, 1)}>Bajar</button>
          )}
          <button class="peligro-texto" onClick={async () => {
            const e = opcionesEj!;
            const nombre = ejOpciones?.name ?? 'Ejercicio';
            setOpcionesEj(null);
            const deshacer = await quitarDeEntreno(w, e);
            avisar(`${nombre} quitado del entreno`, deshacer);
          }}>
            Quitar del entreno
          </button>
        </div>
      </Hoja>

      <Hoja abierta={!!opcionesSerie} cerrar={() => setOpcionesSerie(null)} titulo="Serie">
        <div class="lista-hoja">
          <button onClick={async () => {
            await guardar('gym_sets', opcionesSerie!.id, { warmup: !opcionesSerie!.warmup });
            setOpcionesSerie(null);
          }}>
            {opcionesSerie?.warmup ? 'Marcar como serie normal' : 'Marcar como calentamiento'}
          </button>
          <button class="peligro-texto" onClick={async () => {
            const sid = opcionesSerie!.id;
            setOpcionesSerie(null);
            await borrar('gym_sets', sid);
            avisar('Serie eliminada', () => restaurar('gym_sets', sid));
          }}>
            Eliminar serie
          </button>
        </div>
      </Hoja>

      <Hoja abierta={!!resumen} cerrar={() => ir('/')} titulo="¡Entreno terminado!">
        {resumen && (
          <>
            <div class="marcas">
              <div class="marca"><span>Duración</span><strong>{resumen.duracion}</strong></div>
              <div class="marca"><span>Series</span><strong>{resumen.series}</strong></div>
              {resumen.volumen > 0 && (
                <div class="marca"><span>Volumen</span><strong>{numero(Math.round(resumen.volumen))} {unidad}</strong></div>
              )}
            </div>
            {resumen.records.length > 0 && (
              <p class="hoja-texto">
                <span class="pr">PR</span> Nuevo récord en {resumen.records.join(', ')}.
              </p>
            )}
            <button class="boton primario ancho" onClick={() => ir('/')}>Hecho</button>
          </>
        )}
      </Hoja>
    </main>
  );
}

function TarjetaEjercicio(p: {
  e: Ejercicio | undefined;
  eid: string;
  series: Serie[];
  anteriores: Serie[];
  records: Set<string>;
  unidad: string;
  workoutId: string;
  opciones: () => void;
  opcionesSerie: (s: Serie) => void;
  actual?: string;
}) {
  const { e } = p;
  if (!e) {
    return (
      <section class="ejercicio">
        <div class="ejercicio-cab"><h2>Ejercicio eliminado</h2></div>
      </section>
    );
  }
  let n = 0;
  const cat = categoria(e);
  return (
    <section class={`ejercicio cat-${cat}`}>
      <div class="ejercicio-cab">
        <div class="ejercicio-titulo">
          {cat !== 'fuerza' && <span class="etiqueta-cat">{NOMBRE_CATEGORIA[cat]}</span>}
          <button class="ejercicio-nombre" onClick={() => ir(`/ejercicio/${e.id}`)}>{e.name}</button>
        </div>
        <button class="boton-icono puntos" aria-label={`Opciones de ${e.name}`} onClick={p.opciones}>
          <Icono n="puntos" />
        </button>
      </div>
      {e.notes && <p class="ejercicio-nota">{e.notes}</p>}
      <div class={`tabla tabla-${e.kind}`}>
        <div class="tabla-cab">
          <span>Serie</span>
          <span>Anterior</span>
          {e.kind === 'weight_reps' && <span>{p.unidad}</span>}
          {e.kind !== 'time' && <span>Reps</span>}
          {e.kind === 'time' && <span>Tiempo</span>}
          <span class="sr">Hecha</span>
        </div>
        {p.series.map((s, i) => {
          if (!s.warmup) n++;
          return (
            <FilaSerie key={s.id} s={s} etiqueta={s.warmup ? 'C' : String(n)} e={e} anterior={p.anteriores[i]}
              pr={p.records.has(s.id)} unidad={p.unidad} opciones={() => p.opcionesSerie(s)} actual={p.actual === s.id} />
          );
        })}
      </div>
      <button class="anadir-serie" onClick={() => anadirSerie(p.workoutId, e.id)}>
        <Icono n="mas" tam={16} /> Añadir serie
      </button>
    </section>
  );
}

function FilaSerie({ s, etiqueta, e, anterior, pr, unidad, opciones, actual }: {
  actual: boolean;
  s: Serie;
  etiqueta: string;
  e: Ejercicio;
  anterior?: Serie;
  pr: boolean;
  unidad: string;
  opciones: () => void;
}) {
  const [crono, setCrono] = useState<number | null>(null);
  useTic(crono ? 250 : 60_000);
  const hechaYa = !!s.done_at;
  const fila = useRef<HTMLDivElement>(null);
  const primera = useRef(true);
  // Al pasar a ser la serie que toca (después de marcar la anterior), se acerca a la vista.
  useEffect(() => {
    if (primera.current) {
      primera.current = false;
      return;
    }
    if (!actual || !fila.current) return;
    const r = fila.current.getBoundingClientRect();
    const abajo = window.innerHeight - 170;
    if (r.top < 70 || r.bottom > abajo) {
      const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollBy({ top: r.top - abajo / 2, behavior: quieto ? 'auto' : 'smooth' });
    }
  }, [actual]);

  const poner = (cambios: Partial<Serie>) => guardar('gym_sets', s.id, cambios);

  const marcar = async (extra: Partial<Serie> = {}) => {
    prepararSonido();
    if (hechaYa) return marcarSerie(s.id, false);
    // Lo que no se haya escrito se toma de la vez anterior.
    const v: Partial<Serie> = { ...extra };
    if (e.kind === 'weight_reps' && s.weight == null && anterior?.weight != null) v.weight = anterior.weight;
    if (e.kind !== 'time' && s.reps == null && anterior?.reps != null) v.reps = anterior.reps;
    if (e.kind === 'time' && s.seconds == null && extra.seconds == null && anterior?.seconds != null) v.seconds = anterior.seconds;
    await guardar('gym_sets', s.id, { ...v, done_at: new Date().toISOString() });
    navigator.vibrate?.(15);
    empezarDescanso(e.rest_seconds, e.name);
  };

  return (
    <div ref={fila} class={`serie-fila ${hechaYa ? 'hecha' : ''} ${s.warmup ? 'calentamiento' : ''} ${actual ? 'actual' : ''}`}>
      <button class="serie-num" aria-label={`Opciones de la serie ${etiqueta}`} onClick={opciones}>{etiqueta}</button>
      <button class="serie-anterior" disabled={!anterior} onClick={() =>
        anterior && poner({ weight: anterior.weight, reps: anterior.reps, seconds: anterior.seconds })}>
        <span class="serie-anterior-texto">{anterior ? serieTexto(anterior, e.kind, unidad) : '—'}</span>
        {pr && <span class="pr">PR</span>}
      </button>
      {e.kind === 'weight_reps' && (
        <Campo valor={s.weight} pista={anterior?.weight} decimales etiqueta={unidad} cambiar={(v) => poner({ weight: v })} />
      )}
      {e.kind !== 'time' && (
        <Campo valor={s.reps} pista={anterior?.reps} etiqueta="reps" cambiar={(v) => poner({ reps: v == null ? null : Math.round(v) })} />
      )}
      {e.kind === 'time' && (
        crono ? (
          <button class="campo-crono" onClick={() => {
            const seg = Math.floor((Date.now() - crono) / 1000);
            setCrono(null);
            void marcar({ seconds: seg });
          }}>
            {mmss((Date.now() - crono) / 1000)}
          </button>
        ) : (
          <div class="campo-tiempo">
            <Campo valor={s.seconds} pista={anterior?.seconds} etiqueta="segundos" tiempo
              cambiar={(v) => poner({ seconds: v == null ? null : Math.round(v) })} />
            {!hechaYa && (
              <button class="crono" aria-label="Cronometrar" onClick={() => { prepararSonido(); setCrono(Date.now()); }}>
                <Icono n="play" tam={14} />
              </button>
            )}
          </div>
        )
      )}
      <button class="serie-check" aria-label={hechaYa ? 'Desmarcar serie' : 'Marcar serie como hecha'} aria-pressed={hechaYa}
        onClick={() => marcar()}>
        <Icono n="check" tam={18} />
      </button>
    </div>
  );
}

/** Campo numérico de la tabla: muestra en gris lo de la última vez mientras esté vacío. */
function Campo({ valor, pista, cambiar, etiqueta, decimales, tiempo }: {
  valor: number | null;
  pista?: number | null;
  cambiar: (v: number | null) => void;
  etiqueta: string;
  decimales?: boolean;
  tiempo?: boolean;
}) {
  const ver = (v: number | null | undefined) => (v == null ? '' : tiempo ? mmss(v) : numero(v));
  const [texto, setTexto] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const leer = (t: string): number | null => {
    const x = t.trim().replace(',', '.');
    if (!x) return null;
    if (tiempo && x.includes(':')) {
      const [m, sg] = x.split(':');
      const r = Number(m) * 60 + Number(sg || 0);
      return Number.isFinite(r) ? r : valor;
    }
    const r = Number(x);
    return Number.isFinite(r) && r >= 0 ? r : valor;
  };
  return (
    <input
      ref={ref}
      class="campo-serie"
      inputMode={decimales ? 'decimal' : tiempo ? 'text' : 'numeric'}
      aria-label={etiqueta}
      placeholder={ver(pista)}
      value={texto ?? ver(valor)}
      onFocus={(e) => {
        setTexto(ver(valor));
        requestAnimationFrame(() => (e.target as HTMLInputElement).select());
      }}
      onInput={(e) => setTexto((e.target as HTMLInputElement).value)}
      onBlur={() => {
        if (texto !== null) {
          const v = leer(texto);
          if (v !== valor) cambiar(v);
        }
        setTexto(null);
      }}
      onKeyDown={(e) => e.key === 'Enter' && ref.current?.blur()}
    />
  );
}
