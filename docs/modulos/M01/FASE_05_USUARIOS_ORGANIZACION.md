# M01 — Fase 5: usuarios, organigrama e instituciones
Desarrollo local. PR #12 integrado. Se reutilizan 33 tablas y catálogos de fase 2; sin cambios en migraciones.

## Reglas y decisiones
- Altas administrativas con correo normalizado, edad mínima 13, rol externo, verificación OTP. No se asigna contraseña por administrador: el usuario verifica correo y establece contraseña mediante recuperación. Consentimiento explícito de alta administrativa pendiente de interfaz.
- Perfil propio editable, correo/fecha de nacimiento fuera de edición ordinaria, expediente completo calculado a partir de datos básicos (no equivale a aprobación documental). Datos sensibles no se incluyen en listados. Estados y política MFA exclusivos de Dirección; revocan sesiones. Director y superadministrador protegidos contra modificación administrativa de estado.
- Dirección: designación inicial por superadministrador global con MFA, otra cuenta adulta activa, una sola Dirección vigente, sin autoasignación. MFA obligatorio para designado, sesiones anteriores revocadas. Sucesión posterior pendiente de procedimiento institucional.
- Modalidades voluntario, pasante/practicante, titulación representadas por grupos RH_VOL, RH_PRA, RH_MOD y rol VOLUNTEER. Cambios exclusivos de Dirección, históricos por revocación de adscripciones; menores requieren aval POSTULACION verificado. No se implementa todavía convocatoria, requisitos por convocatoria ni inscripción a cursos. Se bloquea el bypass genérico RBAC de VOLUNTEER e INSTITUTION_REP.
- Cargos, adscripciones, responsables y vínculos con vigencia y revocación. Encargado de área obtiene rol AREA_MANAGER asociado al cargo. Responsables de unidad se gestionan con permiso global. Los representantes son adultos activos, acceso institucional y rol se crean atómicamente; revocación retira rol. No se concede acceso a informes clínicos.
- Formación académica declarada por usuario; título declarado no equivale a acreditación. Director delega credentials.verify a otra cuenta adulta; requiere MFA. Verificador distinto del propietario y PDF SEGURO. Supervisor efectivo y acreditación por especialidad/caso se verifican en módulo profesional; resultado requiereSupervision es preliminar.
- Tutor y menor con perfiles existentes, tutor adulto, menor de 18; revisión administrativa independiente. Aval por tutor verificado con PDF propio, finalidad y alcance, revisión de Dirección. No se implementa todavía portal parental ni consentimiento específico de cada curso/caso.
- PDF multipart, campo file, un archivo por solicitud, máximo 10 MiB, contexto separado, extensión, MIME, firma y EOF básicos, UUID privado y SHA256. No es análisis antivirus. Estado PENDIENTE y sin descarga hasta habilitación; rechazo por revisor autorizado; se revocan avales/acreditaciones verificadas asociados al archivo rechazado. El script document-review.cjs permite exclusivamente habilitar fixtures ficticios revisados de cuentas example.invalid, con hash y actor superadministrador. No usar PDFs reales ni considerar esto un escáner. Integrar antivirus/sandbox y revisión segura antes de producción.
- Auditoría de mutaciones y descargas; no todas las lecturas o errores. Sin borrado físico por API.

## API (prefijo /members)
GET/POST users; GET/PATCH users/:id; POST users/:id/status, security, membership; GET users/:id/history, professional.
GET/POST units; PATCH units/:id; GET units/:id/members (paginación de adscripciones directas de esa unidad).
GET/POST positions, careers, specialties; PATCH cada catálogo /:id.
POST director/:id/bootstrap; positions/assign; positions/assignments/:id/revoke; adscripcions; adscripcions/:id/revoke; responsibilities; responsibilities/:id/revoke.
GET institutions, institutions/admin; POST institutions; PATCH institutions/:id; GET/POST institutions/:id/representatives; POST representatives/:id/revoke.
POST formation, accreditations; GET accreditations/pending; POST accreditations/:id/review, credential-reviewers/:id/grant, credential-reviewers/:id/revoke (id de asignación para revocar).
GET family, family/pending; POST emergency, tutors, tutors/:id/review, tutors/:id/revoke, avals, avals/:id/review, avals/:id/revoke.
GET documents; GET documents/pending/:context; POST documents/:context (multipart file; IDENTIDAD, ACREDITACION, AVAL_PARENTAL, POSTULACION, OTRO); GET documents/:id/download; POST documents/:id/reject.

Swagger etiqueta rutas y seguridad, documenta multipart. Los DTO contienen reglas de validación; esquemas OpenAPI JSON detallados pendientes.

## Validación
Con NestJS detenido, Docker PostgreSQL y Mailpit activos:
powershell -NoProfile -ExecutionPolicy Bypass -File ./scripts/verify-phase5.ps1

Valida infraestructura, compila, Jest, e2e simuladas, integridad SQL, pruebas RBAC y pruebas de servicio contra PostgreSQL real con rollback. El test de Dirección requiere no tener Director vigente; ejecutar antes de designar uno en desarrollo. No modifica cuentas existentes. Pruebas reales HTTP, PDF, revisión parental y acreditaciones de extremo a extremo pendientes de ampliar. No se ha ejecutado compilación ni pruebas en el entorno de edición. No fusionar antes de validar.

## Pendientes y límites
Gestión de sucesión de Director, responsables delegados por área y supervisor profesional específico, consentimiento de alta administrativa, verificación de identidad del tutor, autorización parental vinculada a requisito concreto, antivirus, gestión del ciclo documental, esquemas Swagger de DTO, pruebas de todas las ramas, interfaz frontend y revisión de seguridad. No se afirma cierre completo de fase 5 hasta validar y decidir estos puntos. No se conecta Supabase ni producción.

POST /members/institutions/:id/deactivate revoca vínculos y concesiones institucionales vigentes sin borrar historial. POST /members/specialties/:id/declare registra especialidad declarada, no acreditada. La autorización institucional comprueba institución activa aun para concesiones futuras.
