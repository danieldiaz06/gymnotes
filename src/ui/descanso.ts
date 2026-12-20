/**
 * Cronómetro de descanso. Se guarda la hora de fin (no un contador), así no se
 * pierde si la app se cierra o el móvil se bloquea: al volver sigue donde iba.
 */
export interface Descanso {
  fin: number;
  total: number;
  ejercicio: string;
}

const CLAVE = 'gymnotes.descanso';
const oyentes = new Set<(d: Descanso | null) => void>();
let actual: Descanso | null = leer();
let aviso: ReturnType<typeof setTimeout> | undefined;
let audio: AudioContext | undefined;

function leer(): Descanso | null {
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Descanso | null;
    return d && d.fin > Date.now() - 60_000 ? d : null;
  } catch {
    return null;
  }
}

function poner(d: Descanso | null) {
  actual = d;
  if (d) localStorage.setItem(CLAVE, JSON.stringify(d));
  else localStorage.removeItem(CLAVE);
  clearTimeout(aviso);
  if (d && d.fin > Date.now()) aviso = setTimeout(sonar, d.fin - Date.now());
  oyentes.forEach((f) => f(d));
}
if (actual && actual.fin > Date.now()) aviso = setTimeout(sonar, actual.fin - Date.now());

export const descansoActual = () => actual;
export function escucharDescanso(f: (d: Descanso | null) => void) {
  oyentes.add(f);
  return () => oyentes.delete(f);
}

/** Debe llamarse desde un toque del usuario: iOS solo deja sonar audio tras un gesto. */
export function prepararSonido() {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
  } catch {
    /* sin audio */
  }
}

export function empezarDescanso(segundos: number, ejercicio: string) {
  prepararSonido();
  if (segundos <= 0) return poner(null);
  poner({ fin: Date.now() + segundos * 1000, total: segundos, ejercicio });
}

export function sumarDescanso(segundos: number) {
  if (!actual) return;
  const fin = Math.max(Date.now(), actual.fin) + segundos * 1000;
  if (fin <= Date.now()) return poner(null);
  poner({ ...actual, fin, total: Math.max(actual.total + segundos, 1) });
}

export const pararDescanso = () => poner(null);

function sonar() {
  navigator.vibrate?.([200, 100, 200, 100, 400]);
  if (audio) {
    // Tres pitidos cortos.
    const t0 = audio.currentTime;
    for (let i = 0; i < 3; i++) {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = i === 2 ? 1320 : 880;
      g.gain.setValueAtTime(0.0001, t0 + i * 0.25);
      g.gain.exponentialRampToValueAtTime(0.4, t0 + i * 0.25 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.25 + 0.2);
      o.connect(g).connect(audio.destination);
      o.start(t0 + i * 0.25);
      o.stop(t0 + i * 0.25 + 0.22);
    }
  }
  if (document.visibilityState !== 'visible' && 'Notification' in window && Notification.permission === 'granted') {
    void navigator.serviceWorker?.ready.then((r) =>
      r.showNotification('Descanso terminado', { body: actual?.ejercicio ?? '', tag: 'descanso', silent: false }),
    );
  }
  oyentes.forEach((f) => f(actual));
}
