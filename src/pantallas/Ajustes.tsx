import type { Session } from '@supabase/supabase-js';
import { useEffect, useRef, useState } from 'preact/hooks';
import { exportar, guardarAjustes, importar, type Apariencia } from '../datos/repo';
import { cliente, entrarConEmail, entrarConGoogle, escucharSesion, motor, salir, type EstadoSync } from '../datos/servidor';
import { Cabecera, confirmar, Fila, Grupo, Paso } from '../ui/componentes';
import { mmss } from '../ui/formato';
import { ir, useAjustes } from '../ui/ganchos';

const TEXTO_ESTADO: Record<EstadoSync, string> = {
  sinCuenta: 'Solo en este dispositivo',
  sincronizando: 'Sincronizando…',
  alDia: 'Sincronizado',
  pendiente: 'Cambios pendientes',
  sinConexion: 'Sin conexión: se subirá al volver',
  error: 'Error al sincronizar',
};

function useEstado() {
  const [e, setE] = useState<EstadoSync>(motor.estado);
  useEffect(() => {
    const quitar = motor.escuchar(setE);
    return () => void quitar();
  }, []);
  return e;
}

function useSesion() {
  const [s, setS] = useState<Session | null>(null);
  useEffect(() => {
    const quitar = escucharSesion(setS);
    return () => void quitar();
  }, []);
  return s;
}

/** Punto de estado en la cabecera de Inicio. */
export function EstadoNube() {
  const e = useEstado();
  if (e === 'sinCuenta') return null;
  return (
    <button class={`nube nube-${e}`} title={TEXTO_ESTADO[e]} aria-label={TEXTO_ESTADO[e]} onClick={() => ir('/ajustes')}>
      <span />
    </button>
  );
}

export function Ajustes() {
  const a = useAjustes();
  const sesion = useSesion();
  const estado = useEstado();
  const archivo = useRef<HTMLInputElement>(null);
  const [mensaje, setMensaje] = useState('');
  const [permiso, setPermiso] = useState(typeof Notification === 'undefined' ? 'denied' : Notification.permission);

  const descargar = async () => {
    const blob = new Blob([JSON.stringify(await exportar(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `gymnotes-${new Date().toISOString().slice(0, 10)}.json`;
    enlace.click();
    URL.revokeObjectURL(url);
  };

  const cargar = async (f: File) => {
    try {
      const n = await importar(JSON.parse(await f.text()));
      setMensaje(`✓ Importadas ${n} filas.`);
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : 'No se pudo leer el archivo.');
    }
  };

  return (
    <main class="pantalla">
      <Cabecera />
      <h1 class="titulo-grande">Ajustes</h1>

      <Grupo titulo="Cuenta">
        {sesion ? (
          <>
            <Fila titulo={sesion.user.email ?? 'Conectado'} sub={TEXTO_ESTADO[estado] + (motor.ultimoError && estado === 'error' ? ` (${motor.ultimoError})` : '')} />
            <Fila titulo="Sincronizar ahora" onClick={() => motor.sincronizar()} />
            <Fila titulo={<span class="peligro-texto">Cerrar sesión</span>} onClick={async () => {
              const n = await motor.pendientes();
              const aviso = n > 0
                ? `Hay ${n} cambios sin subir que se perderán. Los datos de este dispositivo se borrarán.`
                : 'Los datos de este dispositivo se borrarán; siguen guardados en tu cuenta.';
              if (await confirmar(aviso, 'Cerrar sesión')) await salir();
            }} />
          </>
        ) : cliente ? (
          <Acceso />
        ) : (
          <Fila titulo="Sin sincronización" sub="Esta versión guarda los datos solo en este dispositivo." />
        )}
      </Grupo>

      <Grupo titulo="Registro">
        <div class="fila columna">
          <span class="etiqueta">Unidad de peso</span>
          <div class="segmentos">
            {(['kg', 'lb'] as const).map((u) => (
              <button key={u} class={a.unidad === u ? 'activo' : ''} aria-pressed={a.unidad === u} onClick={() => guardarAjustes({ unidad: u, pasoPeso: u === 'kg' ? 2.5 : 5 })}>
                {u}
              </button>
            ))}
          </div>
        </div>
        <div class="fila columna">
          <Paso etiqueta={`salto de peso (${a.unidad})`} valor={a.pasoPeso} paso={0.5} decimales
            cambiar={(x) => guardarAjustes({ pasoPeso: Math.max(0.5, x) })} />
        </div>
        <div class="fila columna">
          <Paso etiqueta="descanso para ejercicios nuevos" valor={a.descanso} paso={15} formato={mmss}
            cambiar={(x) => guardarAjustes({ descanso: Math.min(3600, Math.round(x)) })} />
        </div>
        {permiso !== 'granted' && typeof Notification !== 'undefined' && (
          <Fila titulo="Avisar al terminar el descanso" sub="Notificación si estás en otra app (con GymNotes abierto)"
            onClick={async () => setPermiso(await Notification.requestPermission())} />
        )}
      </Grupo>

      <Grupo titulo="Apariencia">
        <div class="fila columna">
          <div class="segmentos">
            {([['sistema', 'Sistema'], ['claro', 'Claro'], ['oscuro', 'Oscuro']] as [Apariencia, string][]).map(([v, t]) => (
              <button key={v} class={a.apariencia === v ? 'activo' : ''} aria-pressed={a.apariencia === v} onClick={() => guardarAjustes({ apariencia: v })}>
                {t}
              </button>
            ))}
          </div>
        </div>
      </Grupo>

      <Grupo titulo="Copia de seguridad">
        <Fila titulo="Exportar a JSON" onClick={descargar} />
        <Fila titulo="Importar desde JSON" onClick={() => archivo.current?.click()} />
        {mensaje && <p class="hoja-texto">{mensaje}</p>}
        <input ref={archivo} type="file" accept="application/json,.json" hidden
          onChange={(e) => {
            const f = (e.target as HTMLInputElement).files?.[0];
            if (f) void cargar(f);
            (e.target as HTMLInputElement).value = '';
          }} />
      </Grupo>

      <p class="pie">GymNotes · sin anuncios ni rastreadores · <a href="https://github.com/danieldiaz06/gymnotes" target="_blank" rel="noopener">código</a></p>
    </main>
  );
}

function Acceso() {
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [crear, setCrear] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const enviar = async (e: Event) => {
    e.preventDefault();
    setOcupado(true);
    setError(await entrarConEmail(email.trim(), clave, crear));
    setOcupado(false);
  };

  return (
    <div class="acceso">
      <p class="hoja-texto">Entra para guardar tus entrenos en la nube y verlos en todos tus dispositivos. Es la misma cuenta que Calendario, Recordatorios y Notas.</p>
      <button class="boton ancho" onClick={async () => setError(await entrarConGoogle())}>Continuar con Google</button>
      <div class="separador"><span>o</span></div>
      <form class="formulario" onSubmit={enviar}>
        <input class="campo" type="email" autoComplete="email" placeholder="Email" value={email} required
          onInput={(e) => setEmail((e.target as HTMLInputElement).value)} />
        <input class="campo" type="password" autoComplete={crear ? 'new-password' : 'current-password'} placeholder="Contraseña"
          value={clave} required minLength={6} onInput={(e) => setClave((e.target as HTMLInputElement).value)} />
        <button class="boton primario ancho" disabled={ocupado}>{crear ? 'Crear cuenta' : 'Entrar'}</button>
      </form>
      {error && <p class={error.startsWith('✓') ? 'ok' : 'error'}>{error}</p>}
      <button class="enlace centrado" onClick={() => setCrear(!crear)}>
        {crear ? 'Ya tengo cuenta' : 'Crear una cuenta nueva'}
      </button>
    </div>
  );
}
