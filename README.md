# CCDB Backend

Sistema web del Centro Cultural Don Bosco. NestJS, TypeScript, Prisma 7 y PostgreSQL.

## M01 - fase 1: infraestructura local

Se reutiliza PostgreSQL 17 en Docker (ccdb-postgres, puerto 5433, base ccdb_dev). Mailpit recibe correos de prueba. No se requiere Supabase CLI ni Supabase Auth.

Consulta [la guía de infraestructura](docs/modulos/M01/FASE_01_INFRAESTRUCTURA_LOCAL.md) y [la decisión de arquitectura](docs/modulos/M01/ADR-001-AUTENTICACION-LOCAL.md).

No utilizar datos personales reales ni conectar servicios productivos. El modelo de negocio, autenticación NestJS y acceso privado a archivos se implementarán en fases posteriores.

## M01 - fase 2

Ver [modelo de datos y migraciones](docs/modulos/M01/FASE_02_MODELO_DATOS.md). Generar Prisma Client con `pnpm db:generate` antes de compilar. No ejecutar migraciones contra producción.
