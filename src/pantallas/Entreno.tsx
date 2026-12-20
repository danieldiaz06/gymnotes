import { useState } from 'preact/hooks';
import { db } from '../datos/db';
import { mapaEjercicios, seriesDe } from '../datos/consultas';
import { anadirAEntreno, borrar, guardar, terminarEntreno } from '../datos/repo';
import { Cabecera, confirmar, Fila, Grupo, Icono, Vacio } from '../ui/componentes';
import { pararDescanso } from '../ui/descanso';
import { dia, duracion, hora, resumen } from '../ui/formato';
import { ir, useAjustes, useConsulta, useTic } from '../ui/ganchos';
import { SelectorEjercicio } from './Selector';

export function Entreno({ id }: { id: string }) {
  useTic(15_000);
  const w = useConsulta(() => db.gym_workouts.get(id), [id]);
  const series = useConsulta(() => seriesDe(id), [id]) ?? [];
  const ejercicios = useConsulta(mapaEjercicios);
  const { unidad } = useAjustes();
  const [elegir, setElegir] = useState(false);

  if (w === undefined) return <main class="pantalla" />;
  if (!w || w.deleted_at) {
    return (
      <main class="pantalla">
        <Cabecera atras="/" />
        <Vacio>Este entrenamiento ya no existe.</Vacio>
      </main>
    );
  }

  const terminado = !!w.finished_at;
  // Los de la lista y, por si acaso, los que tengan series aunque no estén en ella.
  const ids = [...w.exercise_ids, ...series.map((s) => s.exercise_id).filter((x) => !w.exercise_ids.includes(x))]
    .filter((x, i, a) => a.indexOf(x) === i);
  const hechas = series.filter((s) => s.done_at).length;

  const terminar = async () => {
    if (hechas === 0 && !(await confirmar('No has apuntado ninguna serie. ¿Descartar este entreno?', 'Descartar'))) return;
    if (hechas === 0) await borrar('gym_workouts', id);
    else await terminarEntreno(id);
    pararDescanso();
    ir(hechas === 0 ? '/' : '/historial');
  };

  return (
    <main class="pantalla">
      <Cabecera
        atras={terminado ? '/historial' : '/'}
        derecha={
          <button class="boton-icono" aria-label="Eliminar entreno" onClick={async () => {
            if (await confirmar('Se eliminará este entreno con todas sus series.')) {
              await borrar('gym_workouts', id);
              ir(terminado ? '/historial' : '/');
            }
          }}>
            <Icono n="papelera" />
          </button>
        }
      />
      <input class="titulo-editable" value={w.name} aria-label="Nombre del entreno"
        onChange={(e) => guardar('gym_workouts', id, { name: (e.target as HTMLInputElement).value.trim() })} />
      <p class="subtitulo">
        {dia(w.started_at)} · {hora(w.started_at)} · {duracion(w.started_at, w.finished_at)}
        {hechas > 0 && ` · ${hechas} ${hechas === 1 ? 'serie' : 'series'}`}
      </p>

      <Grupo titulo="Ejercicios">
        {ids.length === 0 && <Vacio>Añade el primer ejercicio para empezar a apuntar.</Vacio>}
        {ids.map((eid) => {
          const e = ejercicios?.get(eid);
          const suyas = series.filter((s) => s.exercise_id === eid);
          return (
            <Fila
              key={eid}
              titulo={e?.name ?? 'Ejercicio eliminado'}
              sub={e ? resumen(suyas, e.kind, unidad) : undefined}
              derecha={suyas.length > 0 ? <span class="insignia">{suyas.length}</span> : undefined}
              flecha
              onClick={() => ir(`/entreno/${id}/ejercicio/${eid}`)}
            />
          );
        })}
        <Fila titulo={<span class="con-icono"><Icono n="mas" tam={18} /> Añadir ejercicio</span>} onClick={() => setElegir(true)} />
      </Grupo>

      {!terminado && (
        <button class="boton primario ancho" onClick={terminar}>
          Terminar entreno
        </button>
      )}
      {terminado && (
        <button class="boton ancho" onClick={() => guardar('gym_workouts', id, { finished_at: null })}>
          Reabrir entreno
        </button>
      )}

      <SelectorEjercicio abierta={elegir} cerrar={() => setElegir(false)} excluir={ids}
        elegir={async (eid) => {
          await anadirAEntreno(w, eid);
          ir(`/entreno/${id}/ejercicio/${eid}`);
        }} />
    </main>
  );
}
