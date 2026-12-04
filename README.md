# Treno

App web para entrenar con tus profes y por tu cuenta.

- **Alumnos:** reservan clases (plan mensual o clase suelta), ven sus pagos, rutinas, racha y calendario. También registran entrenamientos personales (running, gimnasio, bici…), que cuentan para la racha.
- **Profes:** arman sus horarios del mes, aceptan alumnos y reservas, asignan clases, cargan pagos y rutinas, y definen sus precios por clase.
- Un alumno puede tener varios profes. Cada profe ve solo a sus alumnos.

## Cómo está hecha

- Página estática, sin build: `index.html` (estilos), `app.js` (la app) y `fb.js` (conexión con Firebase).
- Login con mail y contraseña y datos compartidos en vivo: Firebase (Authentication + Firestore), configurado en `firebase-config.js`.
- Reglas de acceso: `firestore.rules`. La ficha médica se guarda aparte (`medical/{email}`) y solo la ven la persona y sus profes vinculados.
- Instalable en el celular (PWA): `manifest.webmanifest` y `sw.js`. Al publicar un cambio grande, subí la versión de `CACHE` en `sw.js`.
- Publicada con GitHub Pages desde la rama `main`.

## Puesta en marcha

1. Crear un proyecto en la [consola de Firebase](https://console.firebase.google.com).
2. Authentication → Método de acceso → activar **Correo electrónico/contraseña**.
3. Firestore Database → crear base (modo producción).
4. Firestore → Reglas → pegar el contenido de `firestore.rules` y publicar.
5. Authentication → Método de acceso → activar también **Google** (opcional).
6. Configuración del proyecto → Tus apps → agregar app Web y copiar el `firebaseConfig` en `firebase-config.js`.
7. Authentication → Configuración → Dominios autorizados → agregar `juanchixx.github.io`.

## Probar en la compu

Con [Firebase CLI](https://firebase.google.com/docs/cli): `firebase emulators:start --only auth,firestore --project demo-treno`, servir la carpeta (por ejemplo `python3 -m http.server 5500`) y abrir `http://localhost:5500/?emu`.
