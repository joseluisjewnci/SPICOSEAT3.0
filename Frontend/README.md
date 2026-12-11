# PSICOSEAT · Frontend (React + Vite)

Consume la API del backend (`../backend`). Ya no usa `localStorage` para cuentas ni sesión:
la sesión es una cookie `httpOnly` emitida por el servidor y los permisos se leen de `/api/auth/me`.

```bash
npm install
npm run dev        # http://localhost:5173  (proxy de /api -> http://localhost:4000)
npm run build      # genera dist/; el backend lo sirve solo si existe
```

Estructura: `src/api.js` (cliente), `src/hooks.js`, `src/ui.jsx` (componentes comunes), `src/pages/*` (una por pantalla), `src/App.jsx` (sesión, menú por permisos).
El menú se construye con los **permisos** del usuario, no con el nombre del rol; el servidor vuelve a validarlos en cada petición.
