import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { descansoActual, escucharDescanso, pararDescanso, sumarDescanso, type Descanso } from './descanso';
import { mmss } from './formato';
import { ir, useTic } from './ganchos';

// ---------- Iconos (trazos propios, 24×24) ----------
const RUTAS = {
  inicio: 'M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z',
  historial: 'M12 7v5l3 2M3.5 12a8.5 8.5 0 1 0 2.5-6M3 4v4h4',
  ejercicios: 'M6.5 8v8M3.5 10v4M17.5 8v8M20.5 10v4M6.5 12h11',
  ajustes:
    'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM19.4 13.5l1.6 1.2-2 3.4-1.9-.7a7 7 0 0 1-1.7 1l-.3 2h-4l-.3-2a7 7 0 0 1-1.7-1l-1.9.7-2-3.4 1.6-1.2a7 7 0 0 1 0-3l-1.6-1.2 2-3.4 1.9.7a7 7 0 0 1 1.7-1l.3-2h4l.3 2a7 7 0 0 1 1.7 1l1.9-.7 2 3.4-1.6 1.2a7 7 0 0 1 0 3z',
  mas: 'M12 5v14M5 12h14',
  atras: 'M15 5l-7 7 7 7',
  flecha: 'M9 5l7 7-7 7',
  arriba: 'M6 15l6-6 6 6',
  abajo: 'M6 9l6 6 6-6',
  cerrar: 'M6 6l12 12M18 6 6 18',
  papelera: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  play: 'M8 5v14l11-7z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  menos: 'M5 12h14',
  buscar: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  puntos: 'M5 12h.01M12 12h.01M19 12h.01',
  reloj: 'M12 8v4l2.5 2.5M12 21a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM10 2h4',
} as const;
export type NombreIcono = keyof typeof RUTAS;

export function Icono({ n, tam = 22 }: { n: NombreIcono; tam?: number }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={RUTAS[n]} />
    </svg>
  );
}

// ---------- Estructura ----------
export function Cabecera({ titulo, atras, derecha }: { titulo?: string; atras?: string; derecha?: ComponentChildren }) {
  return (
    <header class="cabecera">
      <div class="cab-izq">
        {atras !== undefined && (
          <button class="boton-icono" aria-label="Atrás" onClick={() => (history.length > 1 ? history.back() : ir(atras))}>
            <Icono n="atras" />
          </button>
        )}
      </div>
      <h1 class="cab-titulo">{titulo}</h1>
      <div class="cab-der">{derecha}</div>
    </header>
  );
}

export function Grupo({ titulo, accion, children }: { titulo?: string; accion?: ComponentChildren; children: ComponentChildren }) {
  return (
    <section class="grupo">
      {(titulo || accion) && (
        <div class="grupo-cab">
          <h2>{titulo}</h2>
          {accion}
        </div>
      )}
      <div class="tarjeta">{children}</div>
    </section>
  );
}

export function Fila(p: {
  titulo: ComponentChildren;
  sub?: ComponentChildren;
  derecha?: ComponentChildren;
  onClick?: () => void;
  flecha?: boolean;
}) {
  const contenido = (
    <>
      <div class="fila-texto">
        <div class="fila-titulo">{p.titulo}</div>
        {p.sub && <div class="fila-sub">{p.sub}</div>}
      </div>
      {p.derecha}
      {p.flecha && (
        <span class="fila-flecha">
          <Icono n="flecha" tam={18} />
        </span>
      )}
    </>
  );
  return p.onClick ? (
    <button class="fila" onClick={p.onClick}>
      {contenido}
    </button>
  ) : (
    <div class="fila">{contenido}</div>
  );
}

export function Vacio({ children }: { children: ComponentChildren }) {
  return <p class="vacio">{children}</p>;
}

// ---------- Ventana de abajo (hoja) ----------
export function Hoja({ abierta, cerrar, titulo, children }: {
  abierta: boolean;
  cerrar: () => void;
  titulo: string;
  children: ComponentChildren;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierta) return;
    // autoFocus no funciona en elementos que aparecen después de cargar la página.
    ref.current?.querySelector<HTMLElement>('[autofocus]')?.focus();
    const f = (e: KeyboardEvent) => e.key === 'Escape' && cerrar();
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [abierta]);
  if (!abierta) return null;
  return (
    <div class="velo" onClick={cerrar}>
      <div ref={ref} class="hoja" role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
        <div class="hoja-cab">
          <h2>{titulo}</h2>
          <button class="boton-icono" aria-label="Cerrar" onClick={cerrar}>
            <Icono n="cerrar" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Confirmación propia (sin el diálogo del navegador). */
let abrirConfirmar: ((t: string, b: string, r: (ok: boolean) => void) => void) | null = null;
export function confirmar(texto: string, boton = 'Eliminar'): Promise<boolean> {
  return new Promise((r) => (abrirConfirmar ? abrirConfirmar(texto, boton, r) : r(false)));
}
export function Confirmador() {
  const [p, setP] = useState<{ t: string; b: string; r: (ok: boolean) => void } | null>(null);
  useEffect(() => {
    abrirConfirmar = (t, b, r) => setP({ t, b, r });
    return () => (abrirConfirmar = null);
  }, []);
  const cerrar = (ok: boolean) => {
    p?.r(ok);
    setP(null);
  };
  return (
    <Hoja abierta={!!p} cerrar={() => cerrar(false)} titulo="¿Seguro?">
      <p class="hoja-texto">{p?.t}</p>
      <div class="botones">
        <button class="boton" onClick={() => cerrar(false)}>Cancelar</button>
        <button class="boton peligro" onClick={() => cerrar(true)}>{p?.b}</button>
      </div>
    </Hoja>
  );
}

// ---------- Campo numérico con − y + ----------
export function Paso(p: {
  etiqueta: string;
  valor: number;
  paso: number;
  cambiar: (v: number) => void;
  formato?: (v: number) => string;
  decimales?: boolean;
}) {
  const [texto, setTexto] = useState<string | null>(null);
  const mostrar = p.formato ? p.formato(p.valor) : String(p.valor).replace('.', ',');
  const fijar = (v: number) => p.cambiar(Math.max(0, Math.round(v * 100) / 100));
  return (
    <div class="paso">
      <span class="paso-etiqueta">{p.etiqueta}</span>
      <div class="paso-fila">
        <button class="paso-boton" aria-label={`Menos ${p.etiqueta}`} onClick={() => fijar(p.valor - p.paso)}>
          <Icono n="menos" />
        </button>
        <input
          class="paso-valor"
          inputMode={p.decimales ? 'decimal' : 'numeric'}
          value={texto ?? mostrar}
          aria-label={p.etiqueta}
          onFocus={(e) => {
            setTexto(p.formato ? String(p.valor) : mostrar);
            (e.target as HTMLInputElement).select();
          }}
          onInput={(e) => setTexto((e.target as HTMLInputElement).value)}
          onBlur={() => {
            const v = Number((texto ?? '').replace(',', '.'));
            if (texto !== null && Number.isFinite(v)) fijar(v);
            setTexto(null);
          }}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
        <button class="paso-boton" aria-label={`Más ${p.etiqueta}`} onClick={() => fijar(p.valor + p.paso)}>
          <Icono n="mas" />
        </button>
      </div>
    </div>
  );
}

// ---------- Aviso con «Deshacer» ----------
interface AvisoDatos {
  texto: string;
  deshacer?: () => void | Promise<void>;
  n: number;
}
let ponerAviso: ((a: AvisoDatos | null) => void) | null = null;
let cuenta = 0;
/** Aviso breve abajo; si se pasa `deshacer`, ofrece el botón durante unos segundos. */
export function avisar(texto: string, deshacer?: () => void | Promise<void>) {
  ponerAviso?.({ texto, deshacer, n: ++cuenta });
}
export function Avisos() {
  const [a, setA] = useState<AvisoDatos | null>(null);
  useEffect(() => {
    ponerAviso = setA;
    return () => (ponerAviso = null);
  }, []);
  useEffect(() => {
    if (!a) return;
    const t = setTimeout(() => setA((x) => (x?.n === a.n ? null : x)), 6000);
    return () => clearTimeout(t);
  }, [a]);
  if (!a) return null;
  return (
    <div class="aviso" role="status" key={a.n}>
      <span>{a.texto}</span>
      {a.deshacer && (
        <button class="aviso-boton" onClick={async () => {
          setA(null);
          await a.deshacer!();
        }}>
          Deshacer
        </button>
      )}
    </div>
  );
}

// ---------- Barra del descanso ----------
export function BarraDescanso() {
  const [d, setD] = useState<Descanso | null>(descansoActual());
  useEffect(() => escucharDescanso(setD), []);
  useTic(250);
  const ref = useRef<HTMLDivElement>(null);
  if (!d) return null;
  const queda = (d.fin - Date.now()) / 1000;
  const acabado = queda <= 0;
  // El aviso de «terminado» se quita solo al cabo de medio minuto.
  if (queda < -30) {
    queueMicrotask(pararDescanso);
    return null;
  }
  const progreso = acabado ? 1 : 1 - queda / d.total;
  return (
    <div ref={ref} class={`descanso ${acabado ? 'acabado' : ''}`} role="timer" aria-live="off">
      <div class="descanso-progreso" style={{ transform: `scaleX(${progreso})` }} />
      <div class="descanso-texto">
        <span class="descanso-etiqueta">{acabado ? '¡A por la siguiente!' : `Descanso · ${d.ejercicio}`}</span>
        <span class="descanso-tiempo">{acabado ? '0:00' : mmss(Math.ceil(queda))}</span>
      </div>
      {!acabado && (
        <>
          <button class="descanso-boton" onClick={() => sumarDescanso(-15)}>−15</button>
          <button class="descanso-boton" onClick={() => sumarDescanso(15)}>+15</button>
        </>
      )}
      <button class="descanso-boton" aria-label="Cerrar descanso" onClick={pararDescanso}>
        <Icono n={acabado ? 'check' : 'cerrar'} tam={18} />
      </button>
    </div>
  );
}

// ---------- Pestañas ----------
export function Pestanas({ actual }: { actual: string }) {
  const p: [string, string, NombreIcono][] = [
    ['', 'Inicio', 'inicio'],
    ['historial', 'Historial', 'historial'],
    ['ejercicios', 'Ejercicios', 'ejercicios'],
    ['ajustes', 'Ajustes', 'ajustes'],
  ];
  return (
    <nav class="pestanas">
      {p.map(([ruta, nombre, icono]) => (
        <a key={ruta} href={`#/${ruta}`} class={actual === ruta ? 'activa' : ''} aria-current={actual === ruta ? 'page' : undefined}>
          <Icono n={icono} />
          <span>{nombre}</span>
        </a>
      ))}
    </nav>
  );
}
