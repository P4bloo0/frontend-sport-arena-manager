# Conectar Vercel con Render

1. Despliega los archivos preparados del backend siguiendo `docs/DESPLIEGUE_RENDER.md` en ese repositorio.
2. En Vercel, configura `VITE_API_URL` con la URL HTTPS publica del Gateway, por ejemplo `https://HOST-REAL-DEL-GATEWAY.onrender.com`. No agregues `/api/v1` ni credenciales.
3. En Render, configura `CORS_ORIGINS` del Gateway con el origen exacto del frontend, sin barra final ni rutas. Si tienes varios origenes, separalos por comas.
4. Vuelve a desplegar el frontend. Vite fija las variables en la compilacion; cambiar una variable no actualiza builds anteriores.
5. Prueba catalogo como visitante, login, recarga, logout, jugador rechazado al administrar y acceso de administrador/organizador.

El build falla si falta `VITE_API_URL` o contiene una ruta como `/api/v1`. En Vercel tambien rechaza HTTP y localhost. En desarrollo, el valor por defecto sigue siendo `http://localhost:8080`.

Para compilar localmente:

```powershell
Copy-Item .env.example .env.local
# Edita VITE_API_URL en .env.local
npm ci
npm run build
npm test
```

`vercel.json` ya reescribe las rutas hacia `index.html`, por lo que recargar una ruta de React Router conserva el acceso al frontend.

## Primer acceso con Render Free

Al abrir Acceso, el frontend consulta en paralelo las rutas públicas `/api-docs/auth` y `/api-docs/usuarios` del Gateway. Así autenticación y usuarios pueden arrancar juntos antes del login o del registro. Mientras espera, muestra «Preparando el acceso». No se envían credenciales hasta que ambas rutas devuelven OpenAPI válido y no se reintentan automáticamente operaciones de registro o login.

Las consultas solo se realizan al abrir Acceso o al intentar entrar. No hay un temporizador permanente para mantener los servicios despiertos. Se cancelan al abandonar la página, cada solicitud tiene un límite de 15 segundos y la preparación completa termina a los seis minutos con un aviso para reintentar. Una página HTML de arranque con estado 200 no se considera una API lista.

Render Free vuelve a suspender los servicios tras 15 minutos sin tráfico. Esta preparación reduce el arranque en cadena; no elimina la espera del alojamiento gratuito. Para eliminar esa suspensión hay que cambiar el tipo de instancia de los servicios necesarios; subir solamente el plan del workspace no cambia las instancias Free. [Limitaciones de Render Free](https://render.com/docs/free).

## Manejo de sesion

`useSesion` persiste el JWT, programa renovacion antes de expirar y sincroniza el cierre entre pestanas. `api.js` emite `arena:sesion-invalida` cuando una peticion con token recibe `401`. El hook borra la sesion solamente si ese token sigue siendo el actual. Un `403` informa falta de permisos y mantiene la sesion. Tambien se comprueba la expiracion al recuperar el foco o cambiar visibilidad.

Se mantiene el almacenamiento actual en `localStorage`. Su contenido es accesible a JavaScript y no verifica la firma del JWT: los permisos siempre deben validarse en Spring Security. No guardes contrasenas ni claves del backend en `VITE_*`. Los JWT antiguos sin la nueva audiencia requieren un nuevo login.

Las pruebas de regresion estan en `tests/api.spec.js` y `tests/sesion.spec.jsx`, con Jasmine y Karma. Incluyen 401 protegido, login fallido, 403 sin logout, errores HTTP, persistencia, renovacion, sincronizacion de pestanas y respuestas atrasadas.

Referencias: [Vite en Vercel](https://vercel.com/docs/frameworks/frontend/vite), [variables de entorno](https://vite.dev/guide/env-and-mode).
