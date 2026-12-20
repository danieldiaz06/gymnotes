import { useState } from 'preact/hooks';
import { db, type Rutina } from '../datos/db';
import { entrenoEnCurso, hecha, mapaEjercicios, rutinas, semana, siguienteRutina, ultimasRutinas } from '../datos/consultas';
import { crearRutina, empezarEntreno } from '../datos/repo';
import { Cabecera, Fila, Grupo, Hoja, Icono, Vacio } from '../ui/componentes';
import { duracion, hace, numero } from '../ui/formato';
import { ir, useAjustes, useConsulta, useTic } from '../ui/ganchos';
import { EstadoNube } from './Ajustes';

const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export function Inicio() {
  useTic(30_000);
  const enCurso = useConsulta(async () => {
    const w = await entrenoEnCurso();
    if (!w) return null;
    const s = await db.gym_sets.where('workout_id').equals(w.id).filter((x) => !x.deleted_at).toArray();
    return { w, total: s.length, hechas: s.filter(hecha).length };
  });
  const siguiente = useConsulta(siguienteRutina);
  const lista = useConsulta(rutinas) ?? [];
  const ultimas = useConsulta(ultimasRutinas);
  const nombres = useConsulta(mapaEjercicios);
  const sem = useConsulta(semana);
  const { unidad } = useAjustes();
  const [nueva, setNueva] = useState(false);
  const [nombre, setNombre] = useState('');

  const empezar = async (r?: Rutina) => {
    if (enCurso) return ir(`/entreno/${enCurso.w.id}`);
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

  const hoy = (new Date().getDay() + 6) % 7;
  const ejerciciosDe = (r: Rutina) =>
    r.exercise_ids.map((id) => nombres?.get(id)?.name).filter(Boolean).join(' · ');

  return (
    <main class="pantalla">
      <Cabecera derecha={<EstadoNube />} />
      <h1 class="titulo-grande">Hoy</h1>

      {enCurso ? (
        <button class="destacada en-curso" onClick={() => ir(`/entreno/${enCurso.w.id}`)}>
          <span class="destacada-etiqueta"><span class="punto-vivo" /> En curso · {duracion(enCurso.w.started_at)}</span>
          <strong class="destacada-titulo">{enCurso.w.name}</strong>
          {enCurso.total > 0 && (
            <span class="destacada-barra"><span style={{ transform: `scaleX(${enCurso.hechas / enCurso.total})` }} /></span>
          )}
          <span class="destacada-pie">
            <span>{enCurso.hechas} de {enCurso.total} series</span>
            <span class="destacada-boton">Continuar</span>
          </span>
        </button>
      ) : siguiente ? (
        <div class="destacada">
          <span class="destacada-etiqueta">
            Siguiente{ultimas?.get(siguiente.id) ? ` · la última vez ${hace(ultimas.get(siguiente.id)!)}` : ''}
          </span>
          <strong class="destacada-titulo">{siguiente.name}</strong>
          <span class="destacada-sub">{ejerciciosDe(siguiente)}</span>
          <button class="boton primario ancho con-icono" onClick={() => empezar(siguiente)}>
            <Icono n="play" tam={16} /> Empezar
          </button>
        </div>
      ) : null}

      {sem && (
        <section class="semana" aria-label="Esta semana">
          <div class="semana-dias">
            {DIAS.map((d, i) => (
              <span key={i} class={`semana-dia ${sem.dias.has(i) ? 'hecho' : ''} ${i === hoy ? 'hoy' : ''}`}>
                <span class="semana-punto">{sem.dias.has(i) && <Icono n="check" tam={14} />}</span>
                {d}
              </span>
            ))}
          </div>
          <div class="semana-datos">
            <span><strong>{sem.entrenos}</strong> {sem.entrenos === 1 ? 'entreno' : 'entrenos'}</span>
            <span><strong>{sem.series}</strong> series</span>
            <span><strong>{numero(Math.round(sem.volumen))}</strong> {unidad}</span>
          </div>
        </section>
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
              sub={r.exercise_ids.length === 0 ? 'Sin ejercicios' : ejerciciosDe(r)}
              onClick={() => ir(`/rutina/${r.id}`)}
            />
            <button class="boton-empezar" aria-label={`Empezar ${r.name}`} onClick={() => empezar(r)}
              disabled={!!enCurso || r.exercise_ids.length === 0}>
              <Icono n="play" tam={18} />
            </button>
          </div>
        ))}
      </Grupo>

      {!enCurso && (
        <button class="boton ancho" onClick={() => empezar()}>
          Entreno libre
        </button>
      )}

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
