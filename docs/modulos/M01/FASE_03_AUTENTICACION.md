# M01 Fase 3 — autenticación local

Registro público, rol externo, edad mínima, consentimiento de desarrollo, Argon2id, OTP, verificación y recuperación, JWT de 15 minutos, refresh opaco con rotación y detección de reutilización, revocación, TOTP cifrado AES-GCM, recuperación MFA y auditoría básica. No se modifica el esquema validado. No utilizar datos reales. El correo se envía por SMTP local a Mailpit (127.0.0.1:1025), sin relay externo.

Configurar en .env tres claves independientes: JWT_ACCESS_SECRET, AUTH_DIGEST_KEY y AUTH_TOTP_KEY (cada una 32 bytes hex). Generar cada una con node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))". No copiar claves a Git. Mantener PostgreSQL y Mailpit activos. pnpm db:generate; pnpm run build; pnpm exec jest --runInBand; pnpm exec jest --config ./test/jest-e2e.json --runInBand; pnpm run start:dev.

API /auth: POST register (correo,nombres,apellidos,fechaNacimiento,celular,contrasena,aceptaPrivacidad), verify-email (correo,codigo), resend y forgot-password (correo), reset-password (correo,codigo,contrasena), login (correo,contrasena,recordar?,segundoFactor?), refresh (refreshToken), logout, sessions/revoke (id), change-password (actual,nueva), totp/enroll (contrasena), totp/confirm (codigo); GET me, sessions. Rutas privadas requieren Authorization Bearer accessToken. Los tokens se devuelven en JSON para pruebas locales, no persistir en localStorage; modo navegador HttpOnly/CSRF incorporado; ver cierre. MFA obligatorio para administradores y representantes, sesión limitada hasta enrolamiento. Los códigos de recuperación se muestran una vez. No guardar secretos en logs.

Cierre: pruebas reales automatizadas, documentación de cuerpos OpenAPI y modo navegador incorporados; ejecución local y revisión de seguridad pendientes. Se añade limitación local por IP/identidad, guard reutilizable y bootstrap local. Google Identity Services admite vinculación explícita con contraseña de una cuenta ya verificada; permite alta explícita de cuentas Google nuevas y nunca vincula por correo solamente. La prueba real requiere GOOGLE_CLIENT_ID y frontend de desarrollo con nonce. No se concede cargo Director automáticamente. No se considera lista para producción. El PR contiene la base funcional pero no se afirma que todos los criterios de fase 3 estén cerrados. Las pruebas no fueron ejecutadas en entorno de edición.

## Google y bootstrap
POST /auth/google/challenge devuelve nonce de un uso (5 min). Google Identity Services deberá solicitar ID token con dicho nonce; POST /auth/google/link requiere Bearer, idToken, nonce y contrasena; POST /auth/google/login requiere idToken, nonce y opcional segundoFactor. Cada intento usa un nonce nuevo. No se usa access token Google como identidad. El endpoint verifica firma RS256 con JWKS de Google, issuer, audience, expiración, nonce y correo verificado. El inicio con Google requiere una cuenta local previamente vinculada. El alta directa usa /auth/google/register y exige OTP local.

Bootstrap (después de build): node scripts/bootstrap-admin.cjs admin@example.invalid "Nombre" "Apellido" 1990-01-01. Introducir contraseña en terminal sin eco. Crea una cuenta pendiente de verificación, no asigna Dirección y exige TOTP en primer acceso. Solicitar OTP con resend. Solo se permite una vez y se registra auditoría.

## Verificación funcional local
Usar exclusivamente cuentas ficticias. Detener el watcher antes de compilar. Mantener Docker y Mailpit activos; no ejecutar reset ni editar migraciones. Después de generar claves y compilar, probar en Swagger o cliente HTTP: registro, OTP recibido en Mailpit, OTP incorrecto/reutilizado, login antes/después de verificar, refresh y reutilización, logout, recuperación, cambio de contraseña, cinco intentos fallidos y bloqueo, TOTP con Google Authenticator, reutilización de TOTP y recuperación, y sesiones de otro usuario. No introducir credenciales reales. El script de fase 2 sigue siendo aplicable con servidor detenido, además de pruebas nuevas de criptografía y DTO. No se ejecutaron pruebas de esta rama desde la edición remota; verificar Argon2 nativo y compatibilidad ESM en Windows. No fusionar antes de probar.

## Corrección de compilación
En Windows con TypeScript 5.9.3 y Prisma 7.10.1 se detectaron TS1238/TS1270 por aplicar @Header a la clase y TS2322 por el tipo Buffer<ArrayBufferLike> en un campo Bytes. Se aplica la cabecera a cada ruta y se copia el secreto ya cifrado a Uint8Array con buffer propio. No cambia el cifrado ni el esquema. Se añade comprobación de Cache-Control a la prueba HTTP. Validar nuevamente build, Jest y flujos reales antes de cerrar fase 3.

## Cierre de fase 3
PR #8 integrado. Se agrega registro Google sin contraseña inicial, con nombre, apellidos, fecha de nacimiento, celular, aceptación de privacidad y verificación OTP del correo en todos los casos. No fusiona cuentas existentes por email. Después de verificar, el usuario usa un ID token nuevo con nonce nuevo. Puede establecer contraseña local mediante recuperación; esta es necesaria para enrolar TOTP o cambiar contraseña en la implementación actual. El frontend deberá mostrar ese paso cuando proceda. El desbloqueo temporal se aplica también a Google. Un segundo factor incorrecto ahora devuelve 401, mientras que su ausencia devuelve mfaRequired.

Modo navegador: usar siempre el mismo hostname para frontend y backend (localhost:5173 y localhost:3000), configurar FRONTEND_URL=http://localhost:5173. Enviar credentials: 'include' y X-CCDB-Client: browser en las peticiones; el origen debe coincidir exactamente. Login/refresh devuelven metadatos sin tokens y escriben cookies HttpOnly, SameSite=Strict; el servidor valida Origin y cabecera para operaciones no seguras. Las cookies se eliminan al cerrar sesión o cambiar contraseña. Si el access token expira, renovar antes de logout; la revocación de servidor requiere sesión válida. El modo Bearer/JSON permanece para pruebas CLI. En producción exigir HTTPS/Secure, revisar dominios, CSRF y políticas de cookies; este código está restringido a desarrollo local. No almacenar tokens en localStorage.

## Pruebas finales
Detener NestJS y mantener Docker PostgreSQL/Mailpit activos. Desde raíz, con las mismas claves del .env (NO regenerarlas):

```powershell
pnpm install --frozen-lockfile
docker compose up -d --no-deps mailpit
powershell -NoProfile -ExecutionPolicy Bypass -File ./scripts/verify-phase3.ps1
```

El script reutiliza la verificación de fase 2, arranca su propio servidor, ejecuta pruebas HTTP reales con SMTP y cuentas nuevas @example.invalid, comprueba OTP de un uso, edad, sesiones, rotación, contraseña, TOTP, recuperación, cookies, CSRF y bloqueo. Conserva cuentas ficticias y auditoría para trazabilidad; no toca las cuentas previamente creadas, no muestra secretos y no borra datos. Puede esperar al siguiente intervalo TOTP. No ejecuta migraciones. El servidor se detiene al terminar. No prueba el desbloqueo tras 15 minutos reales ni Google externo. Para Google real se necesita GOOGLE_CLIENT_ID de una aplicación web de desarrollo y frontend GIS configurado para nonce, registro, OTP, login y vinculación; no enviar secretos a terceros. La documentación OpenAPI incorpora cuerpos de solicitud y errores, pero no esquemas detallados de todas las respuestas. Las pruebas no se han ejecutado desde el entorno de edición; no fusionar antes de validar.

El script respeta la ventana de diez solicitudes de login por correo y minuto; puede esperar a que se libere el límite sin alterar su configuración. Si el usuario ejecutó pruebas manuales en otras cuentas inmediatamente antes, dejar que termine la ventana global. No usar cuentas reales.

## Corrección de Swagger
Se repararon las dos expresiones de los patrones OTP y nonce que habían quedado truncadas durante la generación del archivo. Se usa RegExp.source para preservar el ancla final y evitar cadenas sin cierre. Los 37 diagnósticos de TypeScript observados incluyen errores en cascada. No se modifican las reglas de autenticación ni la base de datos. Repetir verify-phase3.ps1 para validar compilación y pruebas.
