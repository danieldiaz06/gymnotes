import { COLUMNAS, TABLAS, type BaseDatos, type Local, type NombreTabla } from './db';

export type EstadoSync = 'sinCuenta' | 'sincronizando' | 'alDia' | 'pendiente' | 'sinConexion' | 'error';

type Fila = Record<string, unknown> & { id: string; updated_at: string };

/** Lo que necesita el motor del servidor (en las pruebas se usa uno falso). */
export interface Remoto {
  /** Filas con updated_at > desde, ordenadas por updated_at. */
  descargar(tabla: NombreTabla, desde: string | null, limite: number): Promise<Fila[]>;
  /** Inserta o actualiza y devuelve las filas tal como quedaron (con su updated_at). */
  subir(tabla: NombreTabla, filas: Record<string, unknown>[]): Promise<Fila[]>;
}

/** Error de red: los cambios esperan y se reintenta más tarde. */
export class SinConexion extends Error {}

/**
 * Sincronización offline-first, la misma idea que en Calendario, Recordatorios y Notas:
 *  - la interfaz solo lee y escribe en IndexedDB;
 *  - las filas con dirty = 1 se suben (siguen ahí aunque se cierre la app);
 *  - se bajan las filas con updated_at posterior al cursor de cada tabla;
 *  - conflicto: gana el último cambio que llega al servidor. Un cambio local pendiente
 *    no se pisa al bajar: se sube después y gana.
 */
export class MotorSync {
  constructor(
    private db: BaseDatos,
    private remoto: Remoto,
    private tamPagina = 500,
  ) {}

  estado: EstadoSync = 'pendiente';
  ultimoError: string | null = null;
  private oyentes = new Set<(e: EstadoSync) => void>();
  private enCurso: Promise<void> | null = null;
  private repetir = false;

  escuchar(f: (e: EstadoSync) => void) {
    this.oyentes.add(f);
    f(this.estado);
    return () => this.oyentes.delete(f);
  }

  poner(e: EstadoSync) {
    this.estado = e;
    this.oyentes.forEach((f) => f(e));
  }

  /** Sube lo pendiente y baja lo nuevo. Nunca lanza: el resultado queda en `estado`. */
  sincronizar(): Promise<void> {
    if (this.enCurso) {
      this.repetir = true;
      return this.enCurso;
    }
    this.enCurso = this.ejecutar().finally(() => {
      this.enCurso = null;
      if (this.repetir) {
        this.repetir = false;
        void this.sincronizar();
      }
    });
    return this.enCurso;
  }

  private async ejecutar() {
    this.poner('sincronizando');
    try {
      for (const t of TABLAS) await this.subir(t);
      for (const t of TABLAS) await this.bajar(t);
      this.ultimoError = null;
      this.poner((await this.pendientes()) > 0 ? 'pendiente' : 'alDia');
    } catch (e) {
      this.ultimoError = e instanceof Error ? e.message : String(e);
      this.poner(e instanceof SinConexion ? 'sinConexion' : 'error');
    }
  }

  async pendientes() {
    let n = 0;
    for (const t of TABLAS) n += await this.db.tabla(t).where('dirty').equals(1).count();
    return n;
  }

  // ---------- Subida ----------
  private async subir(tabla: NombreTabla) {
    const t = this.db.tabla(tabla);
    const sucias = (await t.where('dirty').equals(1).toArray()) as unknown as (Fila & Local)[];
    for (let i = 0; i < sucias.length; i += 200) {
      const lote = sucias.slice(i, i + 200);
      const enviadas = lote.map((f) => aRemoto(tabla, f));
      const devueltas = await this.remoto.subir(tabla, enviadas);
      const porId = new Map(devueltas.map((d) => [d.id, d]));
      await this.db.transaction('rw', t, async () => {
        for (const f of lote) {
          const d = porId.get(f.id);
          if (!d) continue;
          const actual = (await t.get(f.id)) as unknown as (Fila & Local) | undefined;
          if (!actual) continue;
          // Solo queda limpia si nadie la editó mientras se subía.
          const limpia = actual.rev === f.rev;
          await t.update(f.id, {
            server_updated_at: d.updated_at,
            ...(limpia ? { dirty: 0, updated_at: d.updated_at } : {}),
          } as never);
        }
      });
    }
  }

  // ---------- Bajada ----------
  private async bajar(tabla: NombreTabla) {
    const t = this.db.tabla(tabla);
    const clave = `cursor:${tabla}`;
    let cursor = ((await this.db.meta.get(clave))?.valor as string | undefined) ?? null;
    for (;;) {
      const filas = await this.remoto.descargar(tabla, cursor, this.tamPagina);
      if (filas.length === 0) break;
      await this.db.transaction('rw', t, this.db.meta, async () => {
        for (const r of filas) {
          const local = (await t.get(r.id)) as unknown as (Fila & Local) | undefined;
          if (local?.dirty) continue; // se subirá después y ganará
          if (local && mismoInstante(local.server_updated_at, r.updated_at)) continue;
          await t.put({ ...aLocal(tabla, r), dirty: 0, rev: local?.rev ?? 0, server_updated_at: r.updated_at } as never);
        }
        cursor = filas[filas.length - 1].updated_at;
        await this.db.meta.put({ clave, valor: cursor });
      });
      if (filas.length < this.tamPagina) break;
    }
  }
}

/** Solo las columnas del servidor; updated_at lo pone siempre el servidor. */
export function aRemoto(tabla: NombreTabla, f: Record<string, unknown>) {
  const r: Record<string, unknown> = {};
  for (const c of COLUMNAS[tabla] as string[]) if (c !== 'updated_at') r[c] = f[c] ?? null;
  // Filas creadas antes de existir la columna.
  if (tabla === 'gym_sets') r.warmup = f.warmup === true;
  return r;
}

function aLocal(tabla: NombreTabla, r: Record<string, unknown>) {
  const f: Record<string, unknown> = {};
  for (const c of COLUMNAS[tabla] as string[]) f[c] = r[c] ?? null;
  // numeric llega como número o como texto según el cliente.
  if (tabla === 'gym_sets' && typeof f.weight === 'string') f.weight = Number(f.weight);
  if (tabla === 'gym_sets') f.warmup = f.warmup === true;
  for (const c of ['exercise_ids']) if (c in f && !Array.isArray(f[c])) f[c] = [];
  return f;
}

/** Compara instantes aunque lleguen con distinta precisión o zona. */
export function mismoInstante(a: string | null | undefined, b: string | null | undefined) {
  if (!a || !b) return false;
  return micro(a) === micro(b);
}
function micro(s: string) {
  const m = /^(.*?T\d\d:\d\d:\d\d)(?:\.(\d+))?(.*)$/.exec(s);
  if (!m) return s;
  const base = Date.parse(m[1] + (m[3] && m[3] !== 'Z' ? m[3] : 'Z'));
  return `${base}.${(m[2] ?? '').padEnd(6, '0').slice(0, 6)}`;
}
