# M02 — entrega inicial (PR único, borrador)

Base M01: 7e0759c. No se han ejecutado compilaciones, migraciones ni pruebas en esta entrega remota.
No fusionar hasta completar los requisitos y las pruebas de aceptación.

## Disponible
- Nueve modelos Prisma con claves foráneas a M01 y migraciones aditivas.
- Permisos iniciales para programas y preparación administrativa.
- API autenticada: GET /m02/programs, POST /m02/programs, POST /m02/programs/:id/transition, POST /m02/participations, GET /m02/me/participations.
- Eventos y auditoría transaccional de las escrituras iniciales.
- Las participaciones creadas permanecen PENDIENTE: no conceden rol ni autorización operativa.

## Contratos de integración (diseño, aún no API estable)
- M01: Persona, Usuario, UnidadOrganizacional, Adscripcion, Institucion y Documento. M02 no sustituye aún membership().
- M03 agenda: participacion_id, programa_id, asignacion_id, vigencia.
- M04 tareas: asignacion_id, participacion_id, funcion; futuro control por recurso.
- M05 asistencia: participacion_id, asignacion_externa_id, horas_requeridas; M05 calcula horas validadas y evita duplicación.
- M06 informes: participacion_id, periodo, asignacion_externa_id, supervisores; informe mensual obligatorio para las tres modalidades.
- M07 indicadores: eventos y estados autorizados.
- M08 auditoría: m02_evento y Auditoria existente.
- M09 cursos: persona_id y futuras asignaciones docentes.
- M10 finanzas: referencias de persona/programa, sin movimientos monetarios en M02.
- M11 atención: asignación profesional y externa; ningún acceso clínico se concede por estos modelos.
- M12 CMS: publicación explícita de programas, pendiente.
- M13 selección: futuro servicio transaccional de incorporación; selección no concede rol.
- M14 notificaciones: eventos de dominio; no emitir mensajes hasta implementar consumidor.
- M15 certificados: participación cerrada y requisitos acreditados.
- M16 convenios: institución y documento de respaldo; futuro convenio vigente.
- M17 recursos: programa y unidad.
- Todas las referencias son UUID. Los módulos consumidores deberán verificar alcance, vigencia y estado en el servidor; un ID no es permiso.

## Pendiente antes de aprobar el PR
Formalización y revocación por vínculo, compatibilidad con adscripciones existentes y endpoint M01, importación histórica sin inventar condiciones, múltiples modalidades, personas sin cuenta (alta y reclamación), asignaciones y responsables múltiples, supervisión y acreditación, tutores, representantes y aislamiento por asignación, solicitudes y decisiones, requisitos/documentación, prórrogas y cierre, catálogo público, historial autorizado, paginación contextual, pruebas E2E y matriz de las 311 reglas. Los modelos nuevos no equivalen a flujos operativos. No usar datos reales.

## Verificación local
Usar una copia de desarrollo respaldada, pnpm install --frozen-lockfile, pnpm db:validate, pnpm db:generate, pnpm build, pnpm exec jest --runInBand. Solo después, pnpm db:migrate y pnpm db:status. No reset.
