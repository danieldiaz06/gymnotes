import { useState } from 'preact/hooks';
import type { Tipo } from '../datos/db';
import { ejercicios } from '../datos/consultas';
import { crearEjercicio } from '../datos/repo';
import { Fila, Hoja, Icono } from '../ui/componentes';
import { categoria, NOMBRE_TIPO } from '../ui/formato';
import { useConsulta } from '../ui/ganchos';

/** Hoja para elegir un ejercicio o crearlo al momento. */
export function SelectorEjercicio({ abierta, cerrar, elegir, excluir = [] }: {
  abierta: boolean;
  cerrar: () => void;
  elegir: (id: string) => void;
  excluir?: string[];
}) {
  const todos = useConsulta(ejercicios) ?? [];
  const [buscar, setBuscar] = useState('');
  const [tipo, setTipo] = useState<Tipo>('weight_reps');
  const q = buscar.trim().toLowerCase();
  const lista = todos.filter((e) => !excluir.includes(e.id) && e.name.toLowerCase().includes(q));
  const existe = todos.some((e) => e.name.toLowerCase() === q);

  const fin = (id: string) => {
    elegir(id);
    setBuscar('');
    cerrar();
  };

  return (
    <Hoja abierta={abierta} cerrar={cerrar} titulo="Añadir ejercicio">
      <div class="buscador">
        <Icono n="buscar" tam={18} />
        <input placeholder="Buscar o crear" value={buscar} autoFocus
          onInput={(e) => setBuscar((e.target as HTMLInputElement).value)} />
      </div>
      {q && !existe && (
        <div class="crear-ejercicio">
          <div class="segmentos" role="radiogroup" aria-label="Tipo de registro">
            {(Object.keys(NOMBRE_TIPO) as Tipo[]).map((t) => (
              <button key={t} role="radio" aria-checked={tipo === t} class={tipo === t ? 'activo' : ''} onClick={() => setTipo(t)}>
                {NOMBRE_TIPO[t]}
              </button>
            ))}
          </div>
          <button class="boton primario ancho" onClick={async () => fin(await crearEjercicio(buscar, tipo))}>
            Crear «{buscar.trim()}»
          </button>
        </div>
      )}
      <div class="tarjeta lista-hoja">
        {lista.map((e) => (
          <Fila key={e.id} titulo={<span class={`con-punto cat-${categoria(e)}`}>{e.name}</span>} sub={NOMBRE_TIPO[e.kind]} onClick={() => fin(e.id)} />
        ))}
        {lista.length === 0 && !q && <p class="vacio">Escribe el nombre para crear tu primer ejercicio.</p>}
      </div>
    </Hoja>
  );
}
