# M01 — Fase 1: infraestructura local (revisión)

## Alcance
PostgreSQL 17 existente, Mailpit local, validación de entorno, Swagger, Helmet, CORS, validación global y endpoints de salud. Prisma 7 usa el PostgreSQL existente. No hay tablas de negocio, Prisma Client integrado, login, envío de correos ni operaciones de archivos todavía. Véase ADR-001.

## Actualización segura (PowerShell)
Desde la raíz del mismo repositorio que creó el contenedor existente:

```powershell
git fetch origin
git switch feat/m01-local-infrastructure
git pull --ff-only origin feat/m01-local-infrastructure
docker ps -a
docker exec ccdb-postgres pg_isready -U ccdb_admin -d ccdb_dev
```

No borrar ni recrear PostgreSQL. Mantener el archivo .env original con su contraseña real. Si se creó un .env para Supabase en el intento anterior, restaurar las variables del ejemplo ajustando POSTGRES_PASSWORD y DATABASE_URL a las credenciales existentes. Cambiar POSTGRES_PASSWORD en .env no modifica la contraseña de una base ya inicializada.

Configuración compatible: NODE_ENV=development, PORT=3000, FRONTEND_URL=http://localhost:5173, DATABASE_URL=postgresql://ccdb_admin:<contraseña codificada>@localhost:5433/ccdb_dev?schema=public. Si en el futuro Next.js ocupa 3000, usar PORT=4000 y FRONTEND_URL=http://localhost:3000.

Si el contenedor original está detenido, usar docker start ccdb-postgres. Si no existe (instalación nueva), configurar .env y usar docker compose up -d postgres. Si existe pero pertenece a otro proyecto Compose, no recrearlo ni reasignar volúmenes: confirmar sus etiquetas y montajes.

```powershell
docker compose up -d --no-deps mailpit
docker compose ps
pnpm install --frozen-lockfile
pnpm exec prisma validate --config prisma7.config.ts
pnpm run build
pnpm exec jest --runInBand
pnpm exec jest --config ./test/jest-e2e.json --runInBand
pnpm run start:dev
```

Mailpit usa una imagen versionada; requiere Docker Desktop y descarga de imagen si no existe localmente. No publicar SMTP ni interfaz en redes externas. Si hubo un intento anterior de Supabase, sus contenedores/volúmenes no se eliminan desde este PR; no hacen falta para continuar.

## Verificación
En una segunda terminal:
```powershell
Invoke-RestMethod http://127.0.0.1:3000/health
Invoke-RestMethod http://127.0.0.1:3000/health/ready
docker exec ccdb-postgres psql -U ccdb_admin -d ccdb_dev -c "\dt"
```
Esperar status ok en ambas rutas; readiness ejecuta SELECT 1 usando las credenciales TCP de .env. Un resultado sin tablas es normal antes de fase 2. Abrir http://127.0.0.1:3000/docs y http://127.0.0.1:8025 (Mailpit). SMTP local en 127.0.0.1:1025. Para validar SMTP, enviar un mensaje de prueba con un cliente SMTP local; la integración NestJS queda para fase 3.

El backend escucha exclusivamente en loopback. El CSP se desactiva únicamente para Swagger local en esta fase; CORS no sustituye autorización. No registrar secretos. El guard de entorno se aplica al arranque y a Prisma; solo acepta destinos locales previstos. No usar db push, migrate, reset, docker compose down -v ni docker volume prune. Para detener Mailpit: docker compose stop mailpit; detener NestJS con Ctrl+C.

## Almacenamiento
La ruta reservada ./storage/private está ignorada por Git y no se sirve por HTTP. No contiene datos ni archivos versionados. La creación efectiva de directorios, permisos de sistema de archivos, límites MIME/tamaño, análisis y descarga autorizada serán parte del servicio de documentos. Solo datos ficticios.

## Estado de pruebas
Pruebas de guardia incluidas; compilación, Jest, Prisma, imagen Mailpit y ejecución Docker pendientes de comprobación por el equipo local. No se ejecutaron migraciones ni se modificó el contenedor existente.
