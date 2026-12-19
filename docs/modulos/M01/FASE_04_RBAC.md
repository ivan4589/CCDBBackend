# M01 — Fase 4: autorización RBAC
Base: fase 3 validada localmente, PR #10 integrado. No se alteran migraciones ni datos iniciales; se utiliza el modelo de fase 2. Desarrollo local.

## Componentes
- RbacService calcula permisos a partir de roles activos, asignaciones vigentes, permisos individuales, cargo Director vigente, MFA y vínculos institucionales.
- Alcance GLOBAL, PROPIO (ID de usuario propietario), AREA (unidad activa y descendientes activos), INSTITUCION (vínculo activo y coincidencia exacta).
- AuthGuard + PermissionGuard + RequirePermission; contexto siempre resuelto desde el recurso real en servidor. Guard deniega por defecto.
- GET /rbac/me muestra capacidades preliminares. No sustituye autorización por recurso. No se confiere a SUPER_ADMIN acceso clínico ni facultades de Dirección.
- Director con cargo vigente en DIR y MFA obtiene las facultades del catálogo marcadas requiere_direccion. No se asigna cargo Director por esta API; gestión institucional fase 5. Las operaciones de escritura también exigen permisos administrativos concretos.
- Los tres permisos de informes/casos se consideran ligados a recurso: require los deniega, eligibleForResource únicamente indica elegibilidad preliminar. Módulos dueños deberán comprobar expediente, asignación, acreditación, publicación, consentimiento y autorización concreta. No se implementa acceso a registros clínicos.
- Roles del sistema protegidos contra modificación de definición; SUPER_ADMIN no se concede ni revoca por API (bootstrap existente; sucesión controlada pendiente de acordar). Roles personalizados editables solo sin asignaciones vigentes. No se permite autoasignación. Los permisos de administración, sensibles y exclusivos de Dirección no se delegan mediante roles personalizados ni concesión individual genérica. El catálogo personalizado custom.* es extensible, sin acceso automático a endpoints implementados.
- Voluntario requiere membership.change; representantes requieren institutions.representatives.grant y vínculo institucional preexistente; encargado requiere areas.cross.grant. Asignación de ADMIN exige roles.manage. Lotes requieren admission.bulk además de permisos individuales de cada operación; transacción atómica.
- Asignaciones inmediatas, vencimiento opcional, revocación lógica. No se crean asignaciones futuras. Cambios exitosos y denegaciones en mutaciones registradas; no se registran todas las lecturas rechazadas.
- Transacciones serializadas mediante advisory lock para mutaciones RBAC. No es sustituto de control transaccional en módulos posteriores.

## API
Todas las rutas requieren sesión autenticada. Escrituras requieren MFA.
GET /rbac/me, /rbac/roles, /rbac/permissions, /rbac/users/:id/assignments.
POST /rbac/roles {codigo,nombre,descripcion?}; PATCH /rbac/roles/:id {nombre?,descripcion?,activo?}.
POST /rbac/permissions {codigo,recurso,accion,alcance,descripcion?}; código custom.*.
POST /rbac/roles/:id/permissions {permisoId,habilitado}.
POST /rbac/grants/roles y /rbac/grants/permissions {usuarioId,elementoId,alcance,unidadId?,institucionId?,hasta?,motivo}.
POST /rbac/grants/roles/bulk y /rbac/grants/permissions/bulk {asignaciones:[...]} (1–50).
POST /rbac/grants/roles/:id/revoke y /rbac/grants/permissions/:id/revoke {motivo}.
Swagger incorpora cuerpos de solicitud y seguridad Bearer.

## Validación local
Detener watcher; mantener Docker y Mailpit activos. Conservar .env, claves, datos y migraciones.
powershell -NoProfile -ExecutionPolicy Bypass -File ./scripts/verify-phase4.ps1

El script valida Prisma, compila, ejecuta Jest, e2e, integridad SQL, verifica infraestructura y OpenAPI, y ejecuta rbac-smoke.cjs contra la base real con fixtures transaccionales revertidos. Las pruebas de política incluyen ámbitos y confidencialidad; e2e cubre contrato HTTP con servicios simulados. Las pruebas reales RBAC llaman al servicio (no son HTTP reales de todos los endpoints) y no ejecutan todas las ramas, incluidas las asignaciones masivas. Verificar también autenticación con verify-phase3.ps1 si se requiere regresión funcional completa. No se han ejecutado build ni pruebas en el entorno de edición.

## Decisiones pendientes
Validar con CCDB la política de sucesión de SUPER_ADMIN y la concesión de permisos sensibles o individuales reservados. Fase 5: administración de usuarios, director, responsables, adscripciones, vínculos institucionales y acreditaciones. Los permisos sensibles que requieren recurso se integrarán en sus módulos respectivos. El catálogo existente no se elimina ni se vuelve a sembrar. La interfaz frontend se desarrollará en fases posteriores. No usar en producción antes de revisión de seguridad y pruebas.

La asignación masiva exige Dirección y permisos de administración; no se entrega esa facultad por ser SUPER_ADMIN. Las asignaciones sensibles genéricas permanecen bloqueadas hasta definir su flujo de aprobación especializado. No se afirma que la fase esté validada hasta ejecutar las pruebas locales.

## Corrección de compilación OpenAPI
TypeScript TS2322: la inferencia as const de las tuplas de rutas RBAC genera listas required readonly incompatibles con SchemaObject.required (string[]). Se copia la lista a un arreglo mutable al construir el esquema; las operaciones sin campos obligatorios conservan required indefinido. No se cambian DTO, validaciones ni permisos. Repetir build y verify-phase4.ps1 antes de fusionar.
