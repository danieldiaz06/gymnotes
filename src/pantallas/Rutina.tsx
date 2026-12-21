import { useState } from 'preact/hooks';
import { db } from '../datos/db';
import { entrenoEnCurso, mapaEjercicios } from '../datos/consultas';
import { borrar, empezarEntreno, guardar } from '../datos/repo';
import { Cabecera, confirmar, Fila, Grupo, Icono, Vacio } from '../ui/componentes';
import { categoria, NOMBRE_CATEGORIA, NOMBRE_TIPO } from '../ui/formato';
import { ir, useConsulta } from '../ui/ganchos';
import { SelectorEjercicio } from './Selector';

export function Rutina({ id }: { id: string }) {
  const r = useConsulta(() => db.gym_routines.get(id), [id]);
  const nombres = useConsulta(mapaEjercicios);
  const enCurso = useConsulta(entrenoEnCurso);
  const [elegir, setElegir] = useState(false);

  if (r === undefined) return <main class="pantalla" />;
  if (!r || r.deleted_at) {
    return (
      <main class="pantalla">
        <Cabecera atras="/" />
        <Vacio>Esta rutina ya no existe.</Vacio>
      </main>
    );
  }

  const ids = r.exercise_ids;
  const poner = (nuevos: string[]) => guardar('gym_routines', id, { exercise_ids: nuevos });
  const mover = (i: number, d: number) => {
    const n = [...ids];
    [n[i], n[i + d]] = [n[i + d], n[i]];
    void poner(n);
  };

  return (
    <main class="pantalla">
      <Cabecera
        atras="/"
        derecha={
          <button class="boton-icono" aria-label="Eliminar rutina" onClick={async () => {
            if (await confirmar(`Se eliminará la rutina «${r.name}». Tus entrenamientos se conservan.`)) {
              await borrar('gym_routines', id);
              ir('/');
            }
          }}>
            <Icono n="papelera" />
          </button>
        }
      />
      <input class="titulo-editable" value={r.name} placeholder="Nombre de la rutina" aria-label="Nombre de la rutina"
        onChange={(e) => guardar('gym_routines', id, { name: (e.target as HTMLInputElement).value.trim() })} />

      <Grupo titulo="Ejercicios">
        {ids.length === 0 && <Vacio>Añade los ejercicios en el orden en que los haces.</Vacio>}
        {ids.map((eid, i) => {
          const e = nombres?.get(eid);
          const cat = categoria(e);
          return (
            <div class={`fila fila-orden cat-${cat}`} key={eid}>
              <span class="numero">{i + 1}</span>
              <div class="fila-texto">
                <div class="fila-titulo">{e?.name ?? 'Ejercicio eliminado'}</div>
                {e && <div class="fila-sub">{cat !== 'fuerza' && <span class="texto-cat">{NOMBRE_CATEGORIA[cat]} · </span>}{NOMBRE_TIPO[e.kind]}</div>}
              </div>
              <button class="boton-icono" aria-label="Subir" disabled={i === 0} onClick={() => mover(i, -1)}>
                <Icono n="arriba" tam={18} />
              </button>
              <button class="boton-icono" aria-label="Bajar" disabled={i === ids.length - 1} onClick={() => mover(i, 1)}>
                <Icono n="abajo" tam={18} />
              </button>
              <button class="boton-icono" aria-label="Quitar" onClick={() => poner(ids.filter((x) => x !== eid))}>
                <Icono n="cerrar" tam={18} />
              </button>
            </div>
          );
        })}
        <Fila titulo={<span class="con-icono"><Icono n="mas" tam={18} /> Añadir ejercicio</span>} onClick={() => setElegir(true)} />
      </Grupo>

      <button class="boton primario ancho" disabled={!!enCurso || ids.length === 0}
        onClick={async () => ir(`/entreno/${await empezarEntreno(r)}`)}>
        {enCurso ? 'Ya hay un entreno en curso' : 'Empezar entreno'}
      </button>

      <SelectorEjercicio abierta={elegir} cerrar={() => setElegir(false)} excluir={ids}
        elegir={(eid) => poner([...ids, eid])} />
    </main>
  );
}
