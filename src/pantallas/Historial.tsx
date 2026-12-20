import { db, type Entreno } from '../datos/db';
import { historial, inicioSemana } from '../datos/consultas';
import { Cabecera, Fila, Grupo, Vacio } from '../ui/componentes';
import { diaCorto, duracion, mes, numero } from '../ui/formato';
import { ir, useAjustes, useConsulta } from '../ui/ganchos';

interface Resumen {
  series: number;
  volumen: number;
}

export function Historial() {
  const lista = useConsulta(historial) ?? [];
  const { unidad } = useAjustes();
  const resumenes = useConsulta(async () => {
    const m = new Map<string, Resumen>();
    for (const s of await db.gym_sets.filter((x) => !x.deleted_at && !!x.done_at && !x.warmup).toArray()) {
      const r = m.get(s.workout_id) ?? { series: 0, volumen: 0 };
      r.series += 1;
      r.volumen += (s.weight ?? 0) * (s.reps ?? 0);
      m.set(s.workout_id, r);
    }
    return m;
  });

  const porMes = new Map<string, Entreno[]>();
  for (const w of lista) {
    const k = mes(w.started_at);
    if (!porMes.has(k)) porMes.set(k, []);
    porMes.get(k)!.push(w);
  }

  const semana = lista.filter((w) => w.started_at >= inicioSemana().toISOString()).length;
  const racha = rachaSemanas(lista);

  return (
    <main class="pantalla">
      <Cabecera />
      <h1 class="titulo-grande">Historial</h1>
      {lista.length > 0 && (
        <div class="marcas">
          <div class="marca"><span>Esta semana</span><strong>{semana}</strong></div>
          <div class="marca"><span>Racha</span><strong>{racha} {racha === 1 ? 'semana' : 'semanas'}</strong></div>
          <div class="marca"><span>En total</span><strong>{lista.length}</strong></div>
        </div>
      )}
      {lista.length > 0 && <Actividad lista={lista} />}
      {lista.length === 0 && <Vacio>Aquí verás tus entrenos terminados.</Vacio>}
      {[...porMes].map(([m, ws]) => (
        <Grupo key={m} titulo={m}>
          {ws.map((w) => {
            const r = resumenes?.get(w.id);
            return (
              <Fila
                key={w.id}
                titulo={w.name}
                sub={[
                  duracion(w.started_at, w.finished_at),
                  r && `${r.series} ${r.series === 1 ? 'serie' : 'series'}`,
                  r && r.volumen > 0 && `${numero(Math.round(r.volumen))} ${unidad}`,
                ].filter(Boolean).join(' · ')}
                derecha={<span class="fecha">{diaCorto(w.started_at)}</span>}
                flecha
                onClick={() => ir(`/entreno/${w.id}`)}
              />
            );
          })}
        </Grupo>
      ))}
    </main>
  );
}

const clave = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Semanas seguidas (hasta esta o la anterior) con al menos un entreno. */
function rachaSemanas(lista: Entreno[]) {
  const semanas = new Set(lista.map((w) => inicioSemana(new Date(w.started_at)).getTime()));
  const d = inicioSemana();
  // Si esta semana aún no has entrenado, la racha sigue viva desde la anterior.
  if (!semanas.has(d.getTime())) d.setDate(d.getDate() - 7);
  let n = 0;
  while (semanas.has(d.getTime())) {
    n++;
    d.setDate(d.getDate() - 7);
  }
  return n;
}

const SEMANAS = 18;

/** Cuadrícula de actividad: una columna por semana, de lunes a domingo. */
function Actividad({ lista }: { lista: Entreno[] }) {
  const cuenta = new Map<string, number>();
  for (const w of lista) {
    const k = clave(new Date(w.started_at));
    cuenta.set(k, (cuenta.get(k) ?? 0) + 1);
  }
  const hoy = new Date();
  const inicio = inicioSemana();
  inicio.setDate(inicio.getDate() - 7 * (SEMANAS - 1));
  const columnas: { fecha: Date; n: number; futuro: boolean }[][] = [];
  for (let c = 0; c < SEMANAS; c++) {
    const col = [];
    for (let f = 0; f < 7; f++) {
      const fecha = new Date(inicio);
      fecha.setDate(inicio.getDate() + c * 7 + f);
      col.push({ fecha, n: cuenta.get(clave(fecha)) ?? 0, futuro: fecha > hoy });
    }
    columnas.push(col);
  }
  const dias = lista.filter((w) => new Date(w.started_at) >= inicio).length;
  return (
    <section class="grupo">
      <div class="grupo-cab"><h2>Últimas {SEMANAS} semanas · {dias} {dias === 1 ? 'entreno' : 'entrenos'}</h2></div>
      <div class="tarjeta actividad" role="img" aria-label={`${dias} entrenos en las últimas ${SEMANAS} semanas`}>
        {columnas.map((col, i) => (
          <div class="actividad-col" key={i}>
            {col.map((d) => (
              <span key={d.fecha.getTime()} class={`actividad-dia ${d.n ? 'hecho' : ''} ${d.futuro ? 'futuro' : ''}`} />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
