import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';
import { registerSW } from 'virtual:pwa-register';

// Si el ingreso con Google falló, Supabase vuelve con ?error=... en la dirección: guardamos el aviso y limpiamos la URL.
try {
  const q = new URLSearchParams(location.search + '&' + location.hash.replace(/^#/, ''));
  if (q.get('error') || q.get('error_code')) {
    sessionStorage.setItem('login_error', q.get('error_code') === 'bad_oauth_state' ? 'El ingreso con Google se interrumpió (la ventana quedó abierta mucho tiempo o se usó otra pestaña). Probá de nuevo desde esta única pestaña.' : (q.get('error_description') || 'No se pudo ingresar con Google.').replace(/\+/g, ' '));
    history.replaceState(null, '', location.pathname.startsWith('/reservar') ? location.pathname : '/');
  }
} catch { /* nada */ }

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><BrowserRouter><App /></BrowserRouter></React.StrictMode>
);

// Versiones nuevas: se busca actualización al abrir y cada minuto, y la página se recarga sola cuando hay una.
registerSW({ immediate: true, onRegisteredSW(_url, reg) { if (reg) setInterval(() => reg.update().catch(() => {}), 60_000); } });
