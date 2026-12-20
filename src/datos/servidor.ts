import { createClient, type Session } from '@supabase/supabase-js';
import { db, TABLAS, type NombreTabla } from './db';
import { avisarCambios } from './repo';
import { MotorSync, SinConexion, type EstadoSync, type Remoto } from './sync';

const URL_SUPABASE = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const CLAVE = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

/** Sin configuración la app funciona igual, solo en este dispositivo. */
export const cliente = URL_SUPABASE && CLAVE
  ? createClient(URL_SUPABASE, CLAVE, { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true } })
  : null;

function esDeRed(e: unknown) {
  const s = String((e as { message?: string })?.message ?? e);
  return !navigator.onLine || /fetch|network|load failed|timeout|abort/i.test(s);
}

async function red<T>(f: () => PromiseLike<{ data: T | null; error: unknown }>): Promise<T> {
  let r: { data: T | null; error: unknown };
  try {
    r = await f();
  } catch (e) {
    throw esDeRed(e) ? new SinConexion(String(e)) : e;
  }
  if (r.error) {
    const msg = (r.error as { message?: string }).message ?? String(r.error);
    throw esDeRed(r.error) ? new SinConexion(msg) : new Error(msg);
  }
  return r.data as T;
}

const remoto: Remoto = {
  descargar: (tabla, desde, limite) =>
    red(() => {
      let q = cliente!.from(tabla).select('*');
      if (desde) q = q.gt('updated_at', desde);
      return q.order('updated_at', { ascending: true }).limit(limite);
    }),
  subir: async (tabla, filas) => {
    const { data } = await cliente!.auth.getSession();
    const uid = data.session?.user.id;
    if (!uid) throw new SinConexion('sin sesión');
    return red(() => cliente!.from(tabla).upsert(filas.map((f) => ({ ...f, user_id: uid })), { onConflict: 'id' }).select());
  },
};

export const motor = new MotorSync(db, remoto);
motor.poner('sinCuenta');

let sesion: Session | null = null;
const oyentesSesion = new Set<(s: Session | null) => void>();
export function escucharSesion(f: (s: Session | null) => void) {
  oyentesSesion.add(f);
  f(sesion);
  return () => oyentesSesion.delete(f);
}

let retardo: ReturnType<typeof setTimeout> | undefined;
function programar(ms = 1000) {
  if (!sesion) return;
  clearTimeout(retardo);
  retardo = setTimeout(() => void motor.sincronizar(), ms);
}

/** Arranca la sesión, Realtime y los disparadores de sincronización. */
export function iniciarServidor() {
  avisarCambios(() => programar());
  if (!cliente) return;

  let canal: ReturnType<typeof cliente.channel> | null = null;
  cliente.auth.onAuthStateChange((_evento, s) => {
    const antes = sesion?.user.id;
    sesion = s;
    oyentesSesion.forEach((f) => f(s));
    if (s && antes !== s.user.id) {
      void motor.sincronizar();
      canal = cliente!.channel('gymnotes');
      for (const t of TABLAS) {
        canal.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => programar(300));
      }
      canal.subscribe();
    }
    if (!s) {
      if (canal) void cliente!.removeChannel(canal);
      canal = null;
      motor.poner('sinCuenta');
    }
  });

  window.addEventListener('online', () => programar(0));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') programar(0);
  });
  setInterval(() => programar(0), 60_000);
}

export async function entrarConGoogle() {
  if (!cliente) return 'La sincronización no está configurada.';
  const { error } = await cliente.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + location.pathname },
  });
  return error ? traducir(error.message) : null;
}

export async function entrarConEmail(email: string, clave: string, crear: boolean) {
  if (!cliente) return 'La sincronización no está configurada.';
  try {
    if (crear) {
      const { data, error } = await cliente.auth.signUp({ email, password: clave, options: { emailRedirectTo: location.origin + location.pathname } });
      if (error) return traducir(error.message);
      if (!data.session) return '✓ Cuenta creada. Abre el email de confirmación y vuelve a entrar.';
      return null;
    }
    const { error } = await cliente.auth.signInWithPassword({ email, password: clave });
    return error ? traducir(error.message) : null;
  } catch {
    return 'No hay conexión. Inténtalo de nuevo.';
  }
}

/** Cierra la sesión y borra los datos de este dispositivo (siguen en tu cuenta). */
export async function salir() {
  await motor.sincronizar();
  await cliente?.auth.signOut();
  await db.transaction('rw', [...TABLAS.map((t) => db.tabla(t)), db.meta], async () => {
    for (const t of TABLAS) await db.tabla(t as NombreTabla).clear();
    await db.meta.clear();
  });
}

export const pendientes = () => motor.pendientes();
export type { EstadoSync };

function traducir(m: string) {
  if (/invalid login credentials/i.test(m)) return 'Email o contraseña incorrectos.';
  if (/email not confirmed/i.test(m)) return 'Confirma tu email antes de entrar.';
  if (/already registered/i.test(m)) return 'Ya existe una cuenta con ese email.';
  if (/password should be/i.test(m)) return 'La contraseña debe tener al menos 6 caracteres.';
  return m;
}
