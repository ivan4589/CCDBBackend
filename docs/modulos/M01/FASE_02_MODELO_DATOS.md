# M01 — Fase 2: modelo de datos y migraciones

Base: fase 1 validada, PR #3 integrado. Especificación M01 v1.0.0 y ADR-001 (autenticación propia NestJS, PostgreSQL Docker). El campo auth_user_id y las sesiones de Supabase se sustituyen por identidad local, hash Argon2id opcional para OAuth y sesiones propias; no existe username. No se conectan servicios de nube.

## Entregables
- 33 modelos Prisma, 9 enumeraciones, migración inicial PostgreSQL y migración de catálogos.
- Seis roles protegidos, 28 permisos, 28 nodos del organigrama, cargos, catálogos de formación de ejemplo y parámetros iniciales.
- Prisma Client generado localmente, integrado mediante PrismaPg y ciclo de vida NestJS.
- Pruebas SQL transaccionales de integridad (sin conservar datos ficticios) y verificación PowerShell.

## Modelo
| Grupo | Entidades |
|---|---|
| Identidad | Persona, Usuario, ContactoEmergencia |
| Autorización | Rol, Permiso, RolPermiso, UsuarioRol, UsuarioPermiso |
| Organización | UnidadOrganizacional, Cargo, AsignacionCargo, Adscripcion, ResponsableUnidad |
| Familias | RelacionTutor, AutorizacionParental, Consentimiento |
| Formación | Carrera, Especialidad, FormacionAcademica, PersonaEspecialidad, AcreditacionProfesional |
| Instituciones | Institucion, AccesoInstitucional |
| Seguridad | PoliticaSeguridadUsuario, IdentidadOAuth, SesionUsuario, CodigoOTP, FactorTOTP, CodigoRecuperacionMFA, HistorialEstadoUsuario |
| Archivos y auditoría | Documento, Configuracion, Auditoria |

Las relaciones son restrictivas al eliminar; los cambios de negocio usarán revocación y desactivación. IDs UUID, fechas de nacimiento DATE y fechas de eventos TIMESTAMPTZ. Los catálogos no crean cuentas ni contraseñas. Los permisos de Dirección se identifican como tales y no se conceden automáticamente a SUPER_ADMIN. Las operaciones futuras deben comprobar cargo vigente y autorización concreta; los permisos sensibles requieren contexto, acreditación y asignación. No hay acceso clínico implementado.

Los índices parciales previenen concesiones abiertas duplicadas; periodos cerrados y solapamientos con fechas futuras se validarán transaccionalmente en servicios de fase 4/5. Las restricciones SQL adicionales (CHECK, índices parciales, triggers) no están todas representadas en Prisma: preservar las migraciones y revisar cualquier diff antes de aplicarlo. El trigger de acreditación valida al aprobar, no sustituye comprobación continua de vigencia, estado del documento o competencia. El aval parental requiere finalidad separada y se vinculará mediante FK a inscripciones/casos cuando existan. La autorización de tutores exige verificación real en servicios; no se deduce por parentesco declarado.

## Instalación y migración local (PowerShell)
Detener backend con Ctrl+C. Conservar .env original, PostgreSQL existente y su volumen. No usar prisma db push, migrate reset ni docker compose down -v. Las migraciones son para base local inicialmente vacía (confirmado antes de fase 2); si aparecen tablas previas, detener y revisar, no resetear.

```powershell
git fetch origin
git switch feat/m01-database
git pull --ff-only origin feat/m01-database
pnpm install --frozen-lockfile
docker exec ccdb-postgres psql -U ccdb_admin -d ccdb_dev -c "\dt"
pnpm exec prisma validate --config prisma7.config.ts
pnpm exec prisma migrate deploy --config prisma7.config.ts
pnpm exec prisma generate --config prisma7.config.ts
```

Migrate deploy aplica las dos migraciones revisables sin shadow database ni prompts de reset. La segunda es el seed versionado; no ejecutar nuevamente fuera del historial de migración porque volvería a conceder permisos de base retirados por un administrador. Prisma Client no se versiona y debe generarse tras clonar, cambiar esquema o reinstalar dependencias. El esquema utiliza UUID, por lo que los módulos posteriores deben adaptar el DER preliminar BIGSERIAL.

Con el backend detenido (incluido el proceso start:dev en modo vigilancia), ejecutar desde la raíz:
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File ./scripts/verify-phase2.ps1
```
El script compila y arranca temporalmente dist/main.js, verifica la infraestructura y detiene solo el proceso que creó. Después de superar las pruebas, ejecutar pnpm run start:dev normalmente.

Para visualizar:
```powershell
pnpm exec prisma studio --config prisma7.config.ts
```

Solo datos sintéticos. No publicar Studio en red. No editar catálogos protegidos manualmente salvo pruebas controladas.

## Pendientes de implementación
Fase 3: hash real Argon2id, Google OAuth, OTP con digest autenticado, TOTP cifrado y protección anti-replay, rotación y revocación de sesiones, límites y recuperación; los campos son estructuras, no autenticación funcional. Configurar claves independientes y nunca guardar tokens ni códigos claros. Fases 4-5: RBAC contextual, facultades del Director, bootstrap seguro del primer administrador, asignación de roles con auditoría, validación de menores/tutores, verificación profesional y autorización institucional. M02 mantiene modalidades y supervisión institucional; M09/M11/M13 agregan inscripciones, casos, supervisión profesional y postulaciones. Las autorizaciones de documentos clínicos se aplicarán por caso, no por rol general.

El catálogo educativo es ilustrativo, pendiente de validar nombres con CCDB. No se declara que las pruebas hayan pasado hasta ejecutarlas en el entorno real. El PR no ejecuta migraciones ni cambia datos por sí mismo.

## Verificaciones adicionales de integridad
La migración rechaza concesiones públicas de roles internos, representantes sin alcance institucional, encargados sin alcance de área y permisos individuales con alcance incompatible. Las pruebas SQL comprueban también duplicidad de correo, contraseña en claro, autoacreditación y una acreditación ficticia verificada por otra persona. Las restricciones no sustituyen la autorización por actor, la habilitación profesional ni la auditoría de fase 3–5. Se requiere una transacción de servicio para registrar cambios y su auditoría; el usuario de base de datos debe quedar restringido en producción.

## Recuperación del intento fallido P3018 / 42601
Se corrigieron los delimitadores de las dos funciones PL/pgSQL añadidas al final de la migración inicial. Esta corrección del archivo existente se limita a desarrollo inicial donde aún no se aplicó correctamente. Si la migración ya figura como aplicada con éxito, detener y revisar el historial/checksum; no modificarlo manualmente.

Tras actualizar a la rama de corrección, verificar primero las tablas (docker exec ccdb-postgres psql -U ccdb_admin -d ccdb_dev -c "\dt") y pnpm db:status. Verificar el registro con SELECT migration_name, started_at, finished_at, rolled_back_at FROM _prisma_migrations. Si solo existe _prisma_migrations, la migración figura fallida (finished_at y rolled_back_at nulos) y no hay objetos de negocio ni tipos o funciones de la migración, ejecutar:

```powershell
pnpm exec prisma migrate resolve --rolled-back 20261218000100_m01_schema --config prisma7.config.ts
pnpm db:migrate
pnpm db:generate
pnpm db:status
```

La migración original usa BEGIN/COMMIT. No usar reset, db push, DROP ni borrar volúmenes. Si hay objetos parciales o una migración aplicada, detener y revisar antes de resolver. La ejecución PostgreSQL queda pendiente de prueba local.

## Corrección de compilación y verificación
El equipo confirmó las dos migraciones aplicadas, Prisma Client generado, 21 pruebas unitarias, 9 pruebas e2e y pruebas de integridad SQL aprobadas. El chequeo HTTP final falló mientras start:dev y el script compilaban simultáneamente sobre dist (MODULE_NOT_FOUND: ./app.module). Se fija rootDir=src para la compilación Nest, se excluyen los archivos externos de configuración y se desactiva la compilación incremental para builds reproducibles con deleteOutDir. La salida esperada es dist/main.js. El script ahora requiere detener el watcher, comprueba que el puerto 3000 esté libre, compila, ejecuta las pruebas, inicia el JS compilado en un proceso Node propio, espera a que esté disponible, verifica infraestructura y OpenAPI y lo detiene en finally. No detener procesos ajenos ni ejecutar migraciones. No modificar el historial de migraciones que ya fueron aplicadas correctamente. El procedimiento se limita al entorno local estándar (PORT=3000). Validación final del cambio pendiente de ejecución local.
