import { useState } from 'preact/hooks';
import { db, type Tipo } from '../datos/db';
import { ejercicios, mejorSerie, sesionesDe, unaRM } from '../datos/consultas';
import { borrar, guardar } from '../datos/repo';
import { Cabecera, confirmar, Fila, Grupo, Icono, Paso, Vacio } from '../ui/componentes';
import { dia, mmss, NOMBRE_TIPO, numero, serieTexto } from '../ui/formato';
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
          <Fila key={e.id} titulo={e.name} sub={`${NOMBRE_TIPO[e.kind]} · descanso ${mmss(e.rest_seconds)}`} flecha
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

  if (e === undefined) return <main class="pantalla" />;
  if (!e || e.deleted_at) {
    return (
      <main class="pantalla">
        <Cabecera atras="/ejercicios" />
        <Vacio>Este ejercicio ya no existe.</Vacio>
      </main>
    );
  }

  const todas = sesiones.flatMap((s) => s.series);
  const mejor = mejorSerie(e, todas);
  const rm = e.kind === 'weight_reps' && todas.length ? Math.max(...todas.map(unaRM)) : 0;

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
      <input class="titulo-editable" value={e.name} aria-label="Nombre del ejercicio"
        onChange={(ev) => guardar('gym_exercises', id, { name: (ev.target as HTMLInputElement).value.trim() })} />

      {mejor && (
        <div class="marcas">
          <div class="marca">
            <span>Mejor marca</span>
            <strong>{serieTexto(mejor, e.kind, unidad)}</strong>
          </div>
          {rm > 0 && (
            <div class="marca">
              <span>1RM estimado</span>
              <strong>{numero(Math.round(rm * 10) / 10)} {unidad}</strong>
            </div>
          )}
          <div class="marca">
            <span>Sesiones</span>
            <strong>{sesiones.length}</strong>
          </div>
        </div>
      )}

      <Grupo titulo="Registro">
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
            sub={series.map((s) => serieTexto(s, e.kind, unidad)).join(' · ')}
            onClick={() => ir(`/entreno/${entreno.id}`)} />
        ))}
      </Grupo>
    </main>
  );
}
