import { useState } from 'preact/hooks';
import { db, type Categoria, type Serie, type Tipo } from '../datos/db';
import { ejercicios, mejorSerie, sesionesDe, unaRM, valorMarca, volumen, type Sesion } from '../datos/consultas';
import { borrar, guardar } from '../datos/repo';
import { Cabecera, confirmar, Fila, Grupo, Icono, Paso, Vacio } from '../ui/componentes';
import { categoria, dia, diaCorto, mmss, NOMBRE_CATEGORIA, NOMBRE_TIPO, numero, serieTexto } from '../ui/formato';
import { ir, useAjustes, useConsulta } from '../ui/ganchos';
import { SelectorEjercicio } from './Selector';

export function Ejercicios() {
  const lista = useConsulta(ejercicios) ?? [];
  const [nuevo, setNuevo] = useState(false);
  const [buscar, setBuscar] = useState('');
  const q = buscar.trim().toLowerCase();
  const visibles = lista.filter((e) => e.name.toLowerCase().includes(q));

  return (
    <main class="pantalla">
      <Cabecera
        derecha={
          <button class="boton-icono" aria-label="Nuevo ejercicio" onClick={() => setNuevo(true)}>
            <Icono n="mas" />
          </button>
        }
      />
      <h1 class="titulo-grande">Ejercicios</h1>
      {lista.length > 6 && (
        <div class="buscador">
          <Icono n="buscar" tam={18} />
          <input placeholder="Buscar" value={buscar} onInput={(e) => setBuscar((e.target as HTMLInputElement).value)} />
        </div>
      )}
      <Grupo>
        {lista.length === 0 && <Vacio>Tú decides tus ejercicios. Pulsa + para crear el primero.</Vacio>}
        {visibles.map((e) => (
          <Fila key={e.id} titulo={<span class={`con-punto cat-${categoria(e)}`}>{e.name}</span>}
            sub={`${NOMBRE_TIPO[e.kind]} · descanso ${mmss(e.rest_seconds)}`} flecha
            onClick={() => ir(`/ejercicio/${e.id}`)} />
        ))}
      </Grupo>
      <SelectorEjercicio abierta={nuevo} cerrar={() => setNuevo(false)} excluir={lista.map((e) => e.id)}
        elegir={(id) => ir(`/ejercicio/${id}`)} />
    </main>
  );
}

export function Ejercicio({ id }: { id: string }) {
  const e = useConsulta(() => db.gym_exercises.get(id), [id]);
  const sesiones = useConsulta(() => sesionesDe(id), [id]) ?? [];
  const { unidad } = useAjustes();
  const [modo, setModo] = useState<'rm' | 'peso' | 'volumen'>('rm');

  if (e === undefined) return <main class="pantalla" />;
  if (!e || e.deleted_at) {
    return (
      <main class="pantalla">
        <Cabecera atras="/ejercicios" />
        <Vacio>Este ejercicio ya no existe.</Vacio>
      </main>
    );
  }

  const todas = sesiones.flatMap((s) => s.series).filter((s) => !s.warmup);
  const mejor = mejorSerie(e, todas);
  const rm = e.kind === 'weight_reps' && todas.length ? Math.max(...todas.map(unaRM)) : 0;
  const maxVol = e.kind === 'weight_reps' ? Math.max(0, ...sesiones.map((x) => volumen(x.series))) : 0;
  const conPeso = e.kind === 'weight_reps';
  const vista = conPeso ? modo : 'rm';
  const valorSesion = (series: Serie[]) => {
    const validas = series.filter((s) => !s.warmup);
    if (vista === 'peso') return Math.max(0, ...validas.map((s) => s.weight ?? 0));
    if (vista === 'volumen') return volumen(series);
    return Math.max(0, ...validas.map((s) => valorMarca(e.kind, s)));
  };
  const puntos = sesiones
    .slice(0, 20)
    .reverse()
    .map((x) => ({ fecha: x.entreno.started_at, v: valorSesion(x.series) }))
    .filter((x) => x.v > 0);
  const repMax = conPeso ? recordsPorReps(sesiones) : [];

  return (
    <main class="pantalla">
      <Cabecera
        atras="/ejercicios"
        derecha={
          <button class="boton-icono" aria-label="Eliminar ejercicio" onClick={async () => {
            if (await confirmar(`Se eliminará «${e.name}». Las series que ya apuntaste se conservan en el historial.`)) {
              await borrar('gym_exercises', id);
              ir('/ejercicios');
            }
          }}>
            <Icono n="papelera" />
          </button>
        }
      />
      <input class={`titulo-editable cat-${categoria(e)}`} value={e.name} aria-label="Nombre del ejercicio"
        onChange={(ev) => guardar('gym_exercises', id, { name: (ev.target as HTMLInputElement).value.trim() })} />

      {mejor && (
        <div class="marcas">
          <div class="marca">
            <span>Mejor serie</span>
            <strong>{serieTexto(mejor, e.kind, unidad)}</strong>
          </div>
          {rm > 0 && (
            <div class="marca">
              <span>1RM estimado</span>
              <strong>{numero(Math.round(rm * 10) / 10)} {unidad}</strong>
            </div>
          )}
          {maxVol > 0 && (
            <div class="marca">
              <span>Mejor volumen</span>
              <strong>{numero(Math.round(maxVol))} {unidad}</strong>
            </div>
          )}
          <div class="marca">
            <span>Sesiones</span>
            <strong>{sesiones.length}</strong>
          </div>
        </div>
      )}

      {puntos.length >= 2 && (
        <Grupo titulo={conPeso ? `Progreso (${unidad})` : e.kind === 'reps' ? 'Progreso · más repeticiones' : 'Progreso · más tiempo'}>
          {conPeso && (
            <div class="fila columna grafica-modos">
              <div class="segmentos" role="radiogroup" aria-label="Qué mostrar">
                {([['rm', '1RM estimado'], ['peso', 'Peso máximo'], ['volumen', 'Volumen']] as const).map(([m, t]) => (
                  <button key={m} role="radio" aria-checked={modo === m} class={modo === m ? 'activo' : ''} onClick={() => setModo(m)}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Grafica puntos={puntos} formato={e.kind === 'time' ? mmss : (v) => numero(Math.round(v * 10) / 10)} />
        </Grupo>
      )}

      {repMax.length > 0 && (
        <Grupo titulo="Récords por repeticiones">
          {repMax.map((r) => (
            <Fila key={r.reps} titulo={`${r.reps} ${r.reps === 1 ? 'rep' : 'reps'}`}
              derecha={<span class="rep-max"><strong>{numero(r.peso)} {unidad}</strong><span>{diaCorto(r.fecha)}</span></span>} />
          ))}
        </Grupo>
      )}

      <Grupo titulo="Registro">
        <div class="fila columna">
          <div class="segmentos segmentos-cat" role="radiogroup" aria-label="Categoría">
            {(Object.keys(NOMBRE_CATEGORIA) as Categoria[]).map((c) => (
              <button key={c} role="radio" aria-checked={categoria(e) === c} class={`cat-${c} ${categoria(e) === c ? 'activo' : ''}`}
                onClick={() => guardar('gym_exercises', id, { category: c })}>
                {NOMBRE_CATEGORIA[c]}
              </button>
            ))}
          </div>
        </div>
        <div class="fila columna">
          <div class="segmentos" role="radiogroup" aria-label="Tipo de registro">
            {(Object.keys(NOMBRE_TIPO) as Tipo[]).map((t) => (
              <button key={t} role="radio" aria-checked={e.kind === t} class={e.kind === t ? 'activo' : ''}
                onClick={() => guardar('gym_exercises', id, { kind: t })}>
                {NOMBRE_TIPO[t]}
              </button>
            ))}
          </div>
        </div>
        <div class="fila columna">
          <Paso etiqueta="descanso" valor={e.rest_seconds} paso={15} formato={mmss}
            cambiar={(x) => guardar('gym_exercises', id, { rest_seconds: Math.min(3600, Math.round(x)) })} />
        </div>
        <div class="fila columna">
          <textarea class="campo notas" placeholder="Notas (ajustes de la máquina, técnica…)" value={e.notes} rows={2}
            onChange={(ev) => guardar('gym_exercises', id, { notes: (ev.target as HTMLTextAreaElement).value })} />
        </div>
      </Grupo>

      <Grupo titulo="Historial">
        {sesiones.length === 0 && <Vacio>Cuando apuntes series aparecerán aquí.</Vacio>}
        {sesiones.map(({ entreno, series }) => (
          <Fila key={entreno.id} titulo={dia(entreno.started_at)}
            sub={series.map((s) => (s.warmup ? 'C ' : '') + serieTexto(s, e.kind, unidad)).join(' · ')}
            onClick={() => ir(`/entreno/${entreno.id}`)} />
        ))}
      </Grupo>
    </main>
  );
}

/** Línea de progreso por sesión, sin librerías. */
function Grafica({ puntos, formato }: { puntos: { fecha: string; v: number }[]; formato: (v: number) => string }) {
  const W = 320;
  const H = 120;
  const m = { x: 8, y: 14 };
  const vs = puntos.map((p) => p.v);
  let min = Math.min(...vs);
  let max = Math.max(...vs);
  if (max - min < 1e-9) {
    min -= 1;
    max += 1;
  }
  const x = (i: number) => m.x + (i * (W - 2 * m.x)) / (puntos.length - 1);
  const y = (v: number) => m.y + (1 - (v - min) / (max - min)) * (H - 2 * m.y);
  const linea = puntos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const area = `${linea} L${x(puntos.length - 1).toFixed(1)},${H} L${x(0).toFixed(1)},${H} Z`;
  const ultimo = puntos[puntos.length - 1];
  const mejor = Math.max(...vs);
  return (
    <div class="grafica">
      <div class="grafica-datos">
        <span><strong>{formato(ultimo.v)}</strong> último</span>
        <span><strong>{formato(mejor)}</strong> mejor</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img"
        aria-label={`Progreso: de ${formato(puntos[0].v)} a ${formato(ultimo.v)}`}>
        <defs>
          <linearGradient id="relleno" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="var(--marca)" stop-opacity="0.28" />
            <stop offset="1" stop-color="var(--marca)" stop-opacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#relleno)" />
        <path d={linea} fill="none" stroke="var(--marca)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"
          vector-effect="non-scaling-stroke" />
      </svg>
      <div class="grafica-eje">
        <span>{diaCorto(puntos[0].fecha)}</span>
        <span>{diaCorto(ultimo.fecha)}</span>
      </div>
    </div>
  );
}

const REPS = [1, 3, 5, 8, 10, 12];

/** Mejor peso levantado al menos N repeticiones (sin calentamientos). */
function recordsPorReps(sesiones: Sesion[]) {
  const r: { reps: number; peso: number; fecha: string }[] = [];
  // De más a menos reps: si un peso ya sale con más repeticiones, no se repite con menos.
  for (const n of [...REPS].reverse()) {
    let mejor: { peso: number; fecha: string } | null = null;
    for (const { entreno, series } of sesiones) {
      for (const s of series) {
        if (s.warmup || (s.reps ?? 0) < n || !s.weight) continue;
        if (!mejor || s.weight > mejor.peso || (s.weight === mejor.peso && entreno.started_at < mejor.fecha)) {
          mejor = { peso: s.weight, fecha: entreno.started_at };
        }
      }
    }
    if (mejor && !r.some((x) => x.peso >= mejor!.peso)) r.push({ reps: n, ...mejor });
  }
  return r.reverse();
}
