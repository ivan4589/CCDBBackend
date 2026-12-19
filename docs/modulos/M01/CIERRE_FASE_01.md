# M01 — Cierre de infraestructura local

PR #1 integrado. El equipo confirmó PostgreSQL y endpoints /health y /health/ready operativos. Este segundo PR incorpora comprobación conjunta de infraestructura y pruebas HTTP con dependencias simuladas.

## Alcance
- Pool PostgreSQL reutilizable, cierre de conexiones con el ciclo de vida NestJS.
- Mailpit: comprobación HTTP local de disponibilidad; no es todavía un servicio de envío SMTP.
- Almacenamiento privado: directorio ignorado por Git y prueba de escritura temporal, sin rutas públicas.
- Configuración HTTP común al arranque y a pruebas.
- Prisma: se conserva el esquema vacío y su validación; Prisma Client se genera e integra en fase 2 junto a los primeros modelos. No crear tablas artificiales solo para generar el cliente.
- No se implementan autenticación ni políticas de acceso a documentos en fase 1. No usar información real.

## Verificación local
Con .env existente, desde la raíz:
```powershell
docker compose up -d --no-deps mailpit
pnpm install --frozen-lockfile
pnpm run start:dev
```
En otra terminal:
```powershell
Invoke-RestMethod http://127.0.0.1:3000/health/infrastructure
powershell -NoProfile -ExecutionPolicy Bypass -File ./scripts/verify-phase1.ps1
```
Esperar status, database, mailpit, storage = ok. HTTP 503 indica un servicio no disponible. El script no ejecuta migraciones ni borra datos. Comprobar Swagger en http://127.0.0.1:3000/docs y Mailpit en http://127.0.0.1:8025. La comprobación HTTP de Mailpit no prueba entrega SMTP; esta se verificará al implementar el envío de correo.

En Windows verificar permisos NTFS de storage/private; los modos POSIX no son garantía de ACL en Windows. Mantener el repositorio y sus datos fuera de carpetas compartidas. No exponer estos endpoints ni usar esta configuración en producción.

## Criterios de cierre
- Build, Prisma validate, Jest y e2e exitosos.
- Docker PostgreSQL y Mailpit operativos.
- Los tres endpoints de salud responden 200, almacenamiento incluido.
- Swagger accesible y almacenamiento no publicado.
- Sin migraciones ni conexión a producción.
- Revisión y merge del segundo PR tras pruebas locales.

Las pruebas automatizadas y de ejecución del segundo PR aún no se han ejecutado desde el entorno de edición. El siguiente paso es fase 2: modelo de datos y migraciones, Prisma Client y datos iniciales.

## Corrección de compatibilidad Jest/Swagger
El equipo confirmó infraestructura completa, Prisma válido, compilación y 21 pruebas unitarias correctas. Jest e2e no pudo cargar el módulo ESM de Swagger desde la configuración HTTP compartida. Se separa configureSwagger del middleware común y se conserva su llamada en main.ts. Las nueve pruebas e2e siguen utilizando el middleware real y no importan Swagger. El script comprueba adicionalmente /docs-json del backend real; no se omiten pruebas HTTP ni se cambian versiones de dependencias. Reiniciar el backend después de actualizar. La ejecución de las pruebas corregidas está pendiente de confirmación local.
