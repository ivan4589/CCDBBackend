# M01 - Fase 1: infraestructura local

Estado: cambios preparados para revisión. La ejecución con Docker y la compilación deben comprobarse antes de integrar el PR.

## Alcance
- Supabase CLI local (PostgreSQL 17, Auth, Storage, Studio, Mailpit).
- NestJS local con CORS restringido, Helmet, validación global, Swagger y salud.
- Prisma 7: configuración dirigida a la misma base local y guardia contra hosts remotos. Sin migraciones de negocio aún.
- OTP de seis dígitos, confirmación de correo, contraseña de 12 caracteres, TOTP habilitado en Auth. La obligatoriedad por rol, los límites de sesiones y bloqueos, y la edad mínima se aplicarán en la fase de autenticación/autorización; la configuración del proveedor no sustituye esas reglas.
- Tres buckets PDF privados. No hay políticas de acceso para usuarios finales ni subida/descarga de documentos en esta fase. Los límites MIME del proveedor no sustituyen la validación real del PDF y el análisis de archivos.
- No Google OAuth real ni Resend en esta etapa. No se usan datos personales reales.
- Se conserva el esquema Prisma vacío; no crear tablas de negocio hasta fase 2.

## Requisitos
Node.js compatible con las versiones del lockfile (preferir Node 24 LTS), pnpm, Docker Desktop con contenedores Linux y Git. CLI fijado a 3.4.0 para reproducibilidad; comprobar que el registro npm y las imágenes Docker están disponibles.

## Arranque (PowerShell, desde la raíz del backend)
1. Iniciar Docker Desktop. Si existe el contenedor antiguo ccdb-postgres, detenerlo con docker stop ccdb-postgres. No eliminar su volumen.
2. Ejecutar:

```powershell
pnpm install --frozen-lockfile
Copy-Item .env.example .env
npx --yes supabase@3.4.0 --version
npx --yes supabase@3.4.0 start
npx --yes supabase@3.4.0 status
```

No sobrescribir un .env existente: actualizarlo manualmente con los valores locales. Confirmar DATABASE_URL contra la URL de estado (sin parámetros de consulta) y SUPABASE_URL. Las credenciales de ejemplo solo son de la instancia local. No usar credenciales de nube ni copiar claves al frontend. Si se usan otros proyectos Supabase, comprobar que los puertos están libres.

3. En una terminal nueva:

```powershell
pnpm exec prisma validate --config prisma7.config.ts
pnpm run build
pnpm test -- --runInBand
pnpm run test:e2e -- --runInBand
pnpm run start:dev
```

No ejecutar prisma migrate, db push ni reset en esta fase. El modelo vacío se ampliará y se generará el cliente en fase 2.

## Puertos
| Servicio | URL local |
|---|---|
| NestJS | http://127.0.0.1:4000 |
| Swagger | http://127.0.0.1:4000/docs |
| Supabase API | http://127.0.0.1:54321 |
| PostgreSQL | 127.0.0.1:54322 |
| Studio | http://127.0.0.1:54323 |
| Mailpit | http://127.0.0.1:54324 |
| Frontend futuro | http://localhost:3000 |

El backend se vincula exclusivamente a loopback. CORS no es autorización. El CSP de Helmet se deshabilita en este entorno local para la UI Swagger; revisar una política restrictiva para despliegues. Comprobar la exposición de los puertos Docker y restringirlos con firewall local; nunca exponer Studio, Auth, correo ni PostgreSQL a redes no confiables. La CLI puede descargar imágenes de Internet, pero no se enlaza un proyecto Supabase Cloud.

## Verificación manual
```powershell
Invoke-RestMethod http://127.0.0.1:4000/health
Invoke-RestMethod http://127.0.0.1:4000/health/ready
```
Esperar status ok en ambas rutas. La segunda ejecuta SELECT 1, sin devolver credenciales. Si PostgreSQL no está disponible, esperar HTTP 503. Abrir Swagger y Studio, comprobar que los tres buckets aparecen como privados y que no existen políticas de acceso público. Si los buckets no se crean al arrancar, ejecutar npx --yes supabase@3.4.0 seed buckets (sin --remote). Comprobar Mailpit. La prueba de registro OTP y TOTP real queda pendiente de integración Auth; se puede usar una cuenta ficticia en las pruebas posteriores. Verificar rechazo de URL remota con las pruebas unitarias.

## Parada y conservación de datos
Cerrar NestJS con Ctrl+C y ejecutar:
```powershell
npx --yes supabase@3.4.0 stop
```
Para reiniciar, usar start. No usar stop --no-backup, db reset, docker compose down -v ni borrar volúmenes: pueden destruir datos. No ejecutar supabase link, comandos con --remote, despliegues ni migraciones remotas. No utilizar una base de producción ni datos de menores en las pruebas.

## Pendientes y decisiones
- Google OAuth: configurar más adelante credenciales de desarrollo y URI de retorno local; mantener deshabilitado hasta entonces.
- Resend SMTP: solo al preparar producción.
- Fase 2: modelos, migraciones, restricciones e integración Prisma Client; no duplicar auth.users.
- Fases 3-4: login, registro, OTP, TOTP, permisos, sesiones, revocación, auditoría y límites por rol. Ningún acceso clínico ni institucional está implementado aquí.
- El Compose anterior queda retirado del árbol de la rama, sin eliminar contenedores ni volúmenes existentes.
- Pruebas de ejecución y validación de TOML contra el CLI pendientes en un entorno con Docker y pnpm.
- Referencia: https://supabase.com/docs/guides/local-development y https://supabase.com/docs/guides/local-development/cli/config
