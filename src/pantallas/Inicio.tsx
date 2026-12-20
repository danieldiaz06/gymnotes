import { useState } from 'preact/hooks';
import { entrenoEnCurso, mapaEjercicios, rutinas } from '../datos/consultas';
import { crearRutina, empezarEntreno } from '../datos/repo';
import { Cabecera, Fila, Grupo, Hoja, Icono, Vacio } from '../ui/componentes';
import { duracion } from '../ui/formato';
import { ir, useConsulta, useTic } from '../ui/ganchos';
import { EstadoNube } from './Ajustes';

export function Inicio() {
  useTic(30_000);
  const enCurso = useConsulta(entrenoEnCurso);
  const lista = useConsulta(rutinas) ?? [];
  const nombres = useConsulta(mapaEjercicios);
  const [nueva, setNueva] = useState(false);
  const [nombre, setNombre] = useState('');

  const empezar = async (r?: (typeof lista)[number]) => {
    if (enCurso) return ir(`/entreno/${enCurso.id}`);
    ir(`/entreno/${await empezarEntreno(r)}`);
  };

  const crear = async (e: Event) => {
    e.preventDefault();
    if (!nombre.trim()) return;
    const id = await crearRutina(nombre);
    setNueva(false);
    setNombre('');
    ir(`/rutina/${id}`);
  };

  return (
    <main class="pantalla">
      <Cabecera derecha={<EstadoNube />} />
      <h1 class="titulo-grande">GymNotes</h1>

      {enCurso && (
        <button class="en-curso" onClick={() => ir(`/entreno/${enCurso.id}`)}>
          <span class="en-curso-punto" />
          <span class="en-curso-texto">
            <strong>{enCurso.name}</strong>
            <span>En curso · {duracion(enCurso.started_at)}</span>
          </span>
          <span class="en-curso-ir">Seguir</span>
        </button>
      )}

      <Grupo
        titulo="Rutinas"
        accion={
          <button class="enlace" onClick={() => setNueva(true)}>
            <Icono n="mas" tam={18} /> Nueva
          </button>
        }
      >
        {lista.length === 0 && <Vacio>Crea tu primera rutina, por ejemplo «Empuje» o «Pierna».</Vacio>}
        {lista.map((r) => (
          <div class="fila-rutina" key={r.id}>
            <Fila
              titulo={r.name || 'Sin nombre'}
              sub={
                r.exercise_ids.length === 0
                  ? 'Sin ejercicios'
                  : r.exercise_ids.map((id) => nombres?.get(id)?.name).filter(Boolean).join(' · ')
              }
              onClick={() => ir(`/rutina/${r.id}`)}
            />
            <button class="boton-empezar" aria-label={`Empezar ${r.name}`} onClick={() => empezar(r)} disabled={!!enCurso}>
              <Icono n="play" tam={18} />
            </button>
          </div>
        ))}
      </Grupo>

      <button class="boton ancho" onClick={() => empezar()} disabled={!!enCurso}>
        Entreno libre
      </button>

      <Hoja abierta={nueva} cerrar={() => setNueva(false)} titulo="Nueva rutina">
        <form onSubmit={crear} class="formulario">
          <input class="campo" placeholder="Nombre" value={nombre} autoFocus
            onInput={(e) => setNombre((e.target as HTMLInputElement).value)} />
          <button class="boton primario ancho" disabled={!nombre.trim()}>Crear</button>
        </form>
      </Hoja>
    </main>
  );
}
