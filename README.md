<p align="center"><img src="public/icono.svg" width="112" alt="Icono de GymNotes"></p>

<h1 align="center">GymNotes</h1>

<p align="center">Registro de gimnasio minimalista: tus rutinas, tus ejercicios, tus series y el descanso.</p>

<p align="center"><a href="https://gymnotes-xi.vercel.app"><b>Abrir GymNotes</b></a> · <a href="README.en.md">Read in English</a></p>

App web instalable (PWA) para iPhone, Android y ordenador. Funciona **sin conexión** y,
si entras con tu cuenta, se **sincroniza** entre dispositivos a través del mismo
[servidor](https://github.com/danieldiaz06/servidor) (Supabase) que Calendario, Recordatorios y Notas.
Sin anuncios, sin rastreadores y sin nada que no sea apuntar tu entreno.

## Qué hace

- **Rutinas**: crea las tuyas («Empuje», «Pierna»…) con los ejercicios en el orden en que los haces.
- **Ejercicios propios**: no hay catálogo impuesto; tú creas los ejercicios y eliges cómo se apuntan:
  peso y repeticiones, solo repeticiones o tiempo.
- **Una sola plantilla de registro** para todo: botones − / + grandes, «la última vez» en gris para
  saber qué toca, y toca una serie para corregirla.
- **Cronómetro de descanso** que arranca solo al guardar una serie (tiempo propio de cada ejercicio),
  con ±15 s, vibración y pitido al acabar. Guarda la hora de fin, así no se pierde si cierras la app.
- **Cronómetro** para ejercicios de tiempo (plancha, isométricos…).
- **Historial** por entreno y por ejercicio, con mejor marca y 1RM estimado.
- Claro / oscuro, kg / lb, exportar e importar una copia en JSON.

## Instalar

1. Abre [gymnotes-xi.vercel.app](https://gymnotes-xi.vercel.app) en el navegador del móvil.
2. iPhone (Safari): Compartir → **Añadir a pantalla de inicio**. Android (Chrome): menú → **Instalar app**.
3. En el ordenador (Chrome / Edge): el icono de instalar en la barra de direcciones.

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
