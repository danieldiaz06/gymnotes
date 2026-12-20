import { db, type Entreno } from '../datos/db';
import { historial } from '../datos/consultas';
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

  // Racha simple: entrenos en los últimos 7 días.
  const semana = lista.filter((w) => Date.now() - Date.parse(w.started_at) < 7 * 864e5).length;

  return (
    <main class="pantalla">
      <Cabecera />
      <h1 class="titulo-grande">Historial</h1>
      {lista.length > 0 && (
        <div class="marcas">
          <div class="marca"><span>Esta semana</span><strong>{semana}</strong></div>
          <div class="marca"><span>En total</span><strong>{lista.length}</strong></div>
        </div>
      )}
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
