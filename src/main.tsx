import '@fontsource-variable/inter';
import './estilos.css';
import { render } from 'preact';
import { useEffect } from 'preact/hooks';
import { registerSW } from 'virtual:pwa-register';
import { iniciarServidor } from './datos/servidor';
import { BarraDescanso, Confirmador, Pestanas } from './ui/componentes';
import { useAjustes, useRuta } from './ui/ganchos';
import { Ajustes } from './pantallas/Ajustes';
import { Ejercicio, Ejercicios } from './pantallas/Ejercicios';
import { Entreno } from './pantallas/Entreno';
import { Historial } from './pantallas/Historial';
import { Inicio } from './pantallas/Inicio';
import { Registro } from './pantallas/Registro';
import { Rutina } from './pantallas/Rutina';

iniciarServidor();
registerSW({ immediate: true });

function App() {
  const r = useRuta();
  const { apariencia } = useAjustes();

  useEffect(() => {
    const raiz = document.documentElement;
    if (apariencia === 'sistema') raiz.removeAttribute('data-tema');
    else raiz.setAttribute('data-tema', apariencia);
  }, [apariencia]);

  useEffect(() => window.scrollTo(0, 0), [r.join('/')]);

  let pantalla;
  let pestana: string | null = null;
  switch (r[0]) {
    case 'rutina':
      pantalla = <Rutina id={r[1]} />;
      break;
    case 'entreno':
      pantalla = r[2] === 'ejercicio' ? <Registro workoutId={r[1]} exerciseId={r[3]} /> : <Entreno id={r[1]} />;
      break;
    case 'ejercicio':
      pantalla = <Ejercicio id={r[1]} />;
      break;
    case 'historial':
      pantalla = <Historial />;
      pestana = 'historial';
      break;
    case 'ejercicios':
      pantalla = <Ejercicios />;
      pestana = 'ejercicios';
      break;
    case 'ajustes':
      pantalla = <Ajustes />;
      pestana = 'ajustes';
      break;
    default:
      pantalla = <Inicio />;
      pestana = '';
  }

  return (
    <>
      {pantalla}
      <div class="abajo">
        <BarraDescanso />
        {pestana !== null && <Pestanas actual={pestana} />}
      </div>
      <Confirmador />
    </>
  );
}

render(<App />, document.getElementById('app')!);
