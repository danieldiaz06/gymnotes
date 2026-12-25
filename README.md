<p align="center"><img src="public/icono.svg" width="112" alt="Icono de GymNotes"></p>

<h1 align="center">GymNotes</h1>

<p align="center">Registro de gimnasio minimalista: tus rutinas, tus ejercicios, tus series y el descanso.</p>

<p align="center"><a href="https://gymnotes-xi.vercel.app"><b>Abrir GymNotes</b></a> · <a href="README.en.md">Read in English</a></p>

<p align="center"><img src="docs/screenshots/gymnotes.png" alt="Capturas de GymNotes: inicio, entreno, progreso de un ejercicio e historial"></p>

App web instalable (PWA) para iPhone, Android, Linux y Windows. Funciona **sin conexión** y,
si entras con tu cuenta, se **sincroniza** entre dispositivos a través del mismo
[servidor](https://github.com/danieldiaz06/servidor) (Supabase) que Calendario, Recordatorios y Notas.
Sin anuncios, sin rastreadores y sin nada que no sea apuntar tu entreno.

## Qué hace

- **Rutinas en rotación**: crea las tuyas («Empuje», «Pierna»…) y la pantalla de inicio te propone
  la siguiente, la que hace más tiempo que no haces.
- **Ejercicios propios**: no hay catálogo impuesto; tú creas los ejercicios y eliges cómo se apuntan:
  peso y repeticiones, solo repeticiones o tiempo.
- **Categorías con color**: cada ejercicio es de fuerza, calentamiento o isométrico, y en el entreno
  y en las rutinas lleva su color (naranja, verde azulado o violeta) para distinguir cada bloque.
- **Entreno guiado en una sola pantalla**: cada ejercicio con su tabla de series, ya rellenas con lo
  que hiciste la última vez y con la columna «Anterior» para comparar. Cambias lo que haga falta y
  marcas ✓.
- **Récords al momento**: una serie que supera tu mejor marca anterior se marca como **PR**.
- **Series de calentamiento**, que no cuentan para récords ni volumen.
- **Descanso automático** al marcar cada serie (tiempo propio de cada ejercicio), con ±15 s,
  vibración y pitido. Guarda la hora de fin, así no se pierde si cierras la app.
- **Cronómetro** en la propia serie para ejercicios de tiempo (plancha, isométricos…).
- **Progreso**: gráfica por ejercicio (1RM estimado, peso máximo o volumen), récords por
  repeticiones, resumen de la semana, racha de semanas y cuadrícula de actividad.
- **Deshacer** al borrar una serie o quitar un ejercicio, y notas en cada entreno.
- La pantalla no se apaga mientras entrenas. Claro / oscuro, kg / lb, exportar e importar en JSON.

## Instalar

1. Abre [gymnotes-xi.vercel.app](https://gymnotes-xi.vercel.app) en el navegador del móvil.
2. iPhone (Safari): Compartir → **Añadir a pantalla de inicio**. Android (Chrome): menú → **Instalar app**.
3. En el ordenador (Chrome / Edge): el icono de instalar en la barra de direcciones.

**App para Android:** [descarga GymNotes.apk](https://github.com/danieldiaz06/gymnotes/releases/latest/download/GymNotes.apk) (Android 8 o posterior) y ábrela. Abre esta misma web a pantalla
completa con el Chrome del móvil, así que pesa muy poco y comparte la cuenta y los datos con él.

**Linux:** [descarga GymNotes-linux.sh](https://github.com/danieldiaz06/gymnotes/releases/latest/download/GymNotes-linux.sh) y ejecuta `bash GymNotes-linux.sh`. La añade al menú de apps en su propia ventana,
con Chrome, Chromium, Brave, Edge o Vivaldi; con otro navegador se abre en una pestaña. Se quita con `bash GymNotes-linux.sh desinstalar`.

En todos los sitios se actualiza sola: siempre se abre la última versión de la web.

## Cómo está hecha

- **Vite + TypeScript + Preact**: unos 110 kB comprimidos, arranca al instante.
- **IndexedDB (Dexie)**: la app solo lee y escribe en local; todo funciona en el gimnasio sin cobertura.
- **Sincronización offline-first** (`src/datos/sync.ts`), la misma idea que mis apps en Flutter:
  las filas cambiadas quedan marcadas y se suben cuando hay red; se bajan las filas con
  `updated_at` posterior al último cursor; si dos dispositivos cambian lo mismo, gana el último
  que llega al servidor. Realtime avisa de los cambios de otros dispositivos.
- **Supabase**: tablas `gym_*` con RLS (cada usuario solo ve y cambia lo suyo), `updated_at` puesto
  por el servidor y borrado lógico. La migración y su test están en el repo
  [servidor](https://github.com/danieldiaz06/servidor).
- **Service worker** (vite-plugin-pwa): la app entera queda en caché y se actualiza sola.
- **Android y Linux**: una [Trusted Web Activity](https://developer.android.com/develop/ui/views/layout/webapps/trusted-web-activities)
  en [`android/`](android) y un script en [`linux/`](linux), sin copiar la web dentro.

## Desarrollo

```bash
cp .env.example .env   # URL y clave publicable de tu proyecto de Supabase
npm install
npm run dev            # http://localhost:5173
npm test               # pruebas del motor de sincronización
npm run build          # comprueba tipos y genera dist/
```

Sin `.env` la app funciona igual, solo en el dispositivo.

## Límites conocidos

- En iPhone una web instalada no puede sonar con la pantalla bloqueada: el descanso sigue contando
  (se calcula por la hora de fin), pero el pitido solo suena con la app abierta.

## Licencia

MIT
