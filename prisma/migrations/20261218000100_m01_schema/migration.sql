-- M01 phase 2: schema and integrity constraints. PostgreSQL 17.
BEGIN;
CREATE TYPE "EstadoCuenta" AS ENUM ('PENDIENTE_VERIFICACION', 'ACTIVO', 'BLOQUEADO', 'SUSPENDIDO', 'INACTIVO');
CREATE TYPE "Alcance" AS ENUM ('GLOBAL', 'AREA', 'INSTITUCION', 'PROPIO');
CREATE TYPE "TipoUnidad" AS ENUM ('DIRECCION', 'APOYO', 'SECRETARIA', 'AREA', 'UNIDAD', 'GRUPO_PERSONAL');
CREATE TYPE "EstadoRevision" AS ENUM ('PENDIENTE', 'VERIFICADO', 'OBSERVADO', 'RECHAZADO', 'REVOCADO');
CREATE TYPE "CondicionAcademica" AS ENUM ('ESTUDIANTE', 'EGRESADO', 'TITULADO');
CREATE TYPE "FinalidadOTP" AS ENUM ('VERIFICAR_CORREO', 'RECUPERAR_CONTRASENA', 'CAMBIAR_CORREO');
CREATE TYPE "EstadoArchivo" AS ENUM ('PENDIENTE', 'SEGURO', 'RECHAZADO');
CREATE TYPE "FinalidadAval" AS ENUM ('CURSO', 'POSTULACION', 'ATENCION_PROFESIONAL', 'DIVULGACION_INFORME');
CREATE TYPE "OrigenConcesion" AS ENUM ('ADMINISTRATIVO', 'REGISTRO_PUBLICO', 'VINCULACION', 'INSTITUCIONAL');
CREATE TABLE "persona" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "nombres" VARCHAR(120) NOT NULL,
  "apellidos" VARCHAR(120) NOT NULL,
  "fecha_nacimiento" DATE,
  "tipo_documento" VARCHAR(30),
  "documento_identidad" VARCHAR(40),
  "emisor_documento" VARCHAR(60),
  "celular" VARCHAR(30),
  "domicilio" TEXT,
  "foto_documento_id" UUID,
  "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "persona_ck_1" CHECK (length(btrim(nombres)) > 0 AND length(btrim(apellidos)) > 0),
  CONSTRAINT "persona_ck_2" CHECK ((tipo_documento IS NULL AND documento_identidad IS NULL AND emisor_documento IS NULL) OR (tipo_documento IS NOT NULL AND documento_identidad IS NOT NULL AND emisor_documento IS NOT NULL))
);
CREATE TABLE "usuario" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "persona_id" UUID NOT NULL,
  "correo" VARCHAR(254) NOT NULL,
  "contrasena_hash" TEXT,
  "correo_verificado_en" TIMESTAMPTZ(3),
  "estado" "EstadoCuenta" NOT NULL DEFAULT 'PENDIENTE_VERIFICACION',
  "expediente_completo" BOOLEAN NOT NULL DEFAULT false,
  "bloqueado_hasta" TIMESTAMPTZ(3),
  "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "usuario_ck_1" CHECK (correo = lower(btrim(correo)) AND position('@' in correo) > 1),
  CONSTRAINT "usuario_ck_2" CHECK (estado <> 'ACTIVO' OR correo_verificado_en IS NOT NULL),
  CONSTRAINT "usuario_ck_3" CHECK (contrasena_hash IS NULL OR contrasena_hash LIKE '$argon2id$%')
);
CREATE TABLE "rol" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "codigo" VARCHAR(60) NOT NULL,
  "nombre" VARCHAR(120) NOT NULL,
  "descripcion" TEXT,
  "protegido" BOOLEAN NOT NULL DEFAULT false,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "permiso" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "codigo" VARCHAR(100) NOT NULL,
  "recurso" VARCHAR(60) NOT NULL,
  "accion" VARCHAR(60) NOT NULL,
  "descripcion" TEXT,
  "alcance" "Alcance" NOT NULL,
  "requiere_direccion" BOOLEAN NOT NULL DEFAULT false,
  "sensible" BOOLEAN NOT NULL DEFAULT false,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "rol_permiso" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "rol_id" UUID NOT NULL,
  "permiso_id" UUID NOT NULL,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "unidad_organizacional" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "codigo" VARCHAR(60) NOT NULL,
  "nombre" VARCHAR(180) NOT NULL,
  "tipo" "TipoUnidad" NOT NULL,
  "padre_id" UUID,
  "apoya_a_id" UUID,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "unidad_organizacional_ck_1" CHECK (padre_id IS NULL OR padre_id <> id),
  CONSTRAINT "unidad_organizacional_ck_2" CHECK (apoya_a_id IS NULL OR apoya_a_id <> id),
  CONSTRAINT "unidad_organizacional_ck_3" CHECK (tipo <> 'APOYO' OR (padre_id IS NULL AND apoya_a_id IS NOT NULL))
);
CREATE TABLE "institucion" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "nombre" VARCHAR(200) NOT NULL,
  "tipo" VARCHAR(80) NOT NULL,
  "correo_contacto" VARCHAR(254),
  "celular" VARCHAR(30),
  "direccion" TEXT,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "usuario_rol" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "usuario_id" UUID NOT NULL,
  "rol_id" UUID NOT NULL,
  "alcance" "Alcance" NOT NULL,
  "unidad_id" UUID,
  "institucion_id" UUID,
  "origen" "OrigenConcesion" NOT NULL DEFAULT 'ADMINISTRATIVO',
  "origen_referencia" VARCHAR(120),
  "asignado_por_id" UUID,
  "motivo" TEXT,
  "desde" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "hasta" TIMESTAMPTZ(3),
  "revocado_en" TIMESTAMPTZ(3),
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "usuario_rol_ck_1" CHECK ((alcance IN ('GLOBAL','PROPIO') AND unidad_id IS NULL AND institucion_id IS NULL) OR (alcance = 'AREA' AND unidad_id IS NOT NULL AND institucion_id IS NULL) OR (alcance = 'INSTITUCION' AND institucion_id IS NOT NULL AND unidad_id IS NULL)),
  CONSTRAINT "usuario_rol_ck_2" CHECK (hasta IS NULL OR hasta > desde),
  CONSTRAINT "usuario_rol_ck_3" CHECK (revocado_en IS NULL OR revocado_en >= desde),
  CONSTRAINT "usuario_rol_ck_4" CHECK (origen <> 'ADMINISTRATIVO' OR (asignado_por_id IS NOT NULL AND motivo IS NOT NULL)),
  CONSTRAINT "usuario_rol_ck_5" CHECK (origen <> 'VINCULACION' OR origen_referencia IS NOT NULL)
);
CREATE TABLE "usuario_permiso" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "usuario_id" UUID NOT NULL,
  "permiso_id" UUID NOT NULL,
  "alcance" "Alcance" NOT NULL,
  "unidad_id" UUID,
  "institucion_id" UUID,
  "autorizado_por_id" UUID NOT NULL,
  "motivo" TEXT NOT NULL,
  "desde" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "hasta" TIMESTAMPTZ(3),
  "revocado_en" TIMESTAMPTZ(3),
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "usuario_permiso_ck_1" CHECK ((alcance IN ('GLOBAL','PROPIO') AND unidad_id IS NULL AND institucion_id IS NULL) OR (alcance = 'AREA' AND unidad_id IS NOT NULL AND institucion_id IS NULL) OR (alcance = 'INSTITUCION' AND institucion_id IS NOT NULL AND unidad_id IS NULL)),
  CONSTRAINT "usuario_permiso_ck_2" CHECK (hasta IS NULL OR hasta > desde),
  CONSTRAINT "usuario_permiso_ck_3" CHECK (revocado_en IS NULL OR revocado_en >= desde),
  CONSTRAINT "usuario_permiso_ck_4" CHECK (usuario_id <> autorizado_por_id),
  CONSTRAINT "usuario_permiso_ck_5" CHECK (length(btrim(motivo)) > 0)
);
CREATE TABLE "cargo" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "codigo" VARCHAR(60) NOT NULL,
  "nombre" VARCHAR(120) NOT NULL,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "protegido" BOOLEAN NOT NULL DEFAULT false,
  "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "asignacion_cargo" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "persona_id" UUID NOT NULL,
  "cargo_id" UUID NOT NULL,
  "unidad_id" UUID,
  "asignado_por_id" UUID,
  "motivo" TEXT NOT NULL,
  "desde" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "hasta" TIMESTAMPTZ(3),
  "revocado_en" TIMESTAMPTZ(3),
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "asignacion_cargo_ck_1" CHECK (hasta IS NULL OR hasta > desde),
  CONSTRAINT "asignacion_cargo_ck_2" CHECK (revocado_en IS NULL OR revocado_en >= desde)
);
CREATE TABLE "adscripcion" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "persona_id" UUID NOT NULL,
  "unidad_id" UUID NOT NULL,
  "motivo" TEXT NOT NULL,
  "asignado_por_id" UUID NOT NULL,
  "desde" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "hasta" TIMESTAMPTZ(3),
  "revocado_en" TIMESTAMPTZ(3),
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "adscripcion_ck_1" CHECK (hasta IS NULL OR hasta > desde),
  CONSTRAINT "adscripcion_ck_2" CHECK (revocado_en IS NULL OR revocado_en >= desde)
);
CREATE TABLE "responsable_unidad" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "persona_id" UUID NOT NULL,
  "unidad_id" UUID NOT NULL,
  "autorizado_por_id" UUID NOT NULL,
  "desde" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "hasta" TIMESTAMPTZ(3),
  "revocado_en" TIMESTAMPTZ(3),
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "responsable_unidad_ck_1" CHECK (hasta IS NULL OR hasta > desde),
  CONSTRAINT "responsable_unidad_ck_2" CHECK (revocado_en IS NULL OR revocado_en >= desde)
);
CREATE TABLE "documento" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "propietario_id" UUID NOT NULL,
  "cargado_por_id" UUID,
  "clave_privada" VARCHAR(300) NOT NULL,
  "nombre_original" VARCHAR(255) NOT NULL,
  "mime" VARCHAR(100) NOT NULL,
  "tamano_bytes" INTEGER NOT NULL,
  "sha256" VARCHAR(64) NOT NULL,
  "estado_seguridad" "EstadoArchivo" NOT NULL DEFAULT 'PENDIENTE',
  "contexto" VARCHAR(80) NOT NULL,
  "eliminado_en" TIMESTAMPTZ(3),
  "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "documento_ck_1" CHECK (tamano_bytes > 0 AND tamano_bytes <= 10485760),
  CONSTRAINT "documento_ck_2" CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "documento_ck_3" CHECK (mime IN ('application/pdf','image/jpeg','image/png','image/webp')),
  CONSTRAINT "documento_ck_4" CHECK (length(clave_privada) > 0 AND left(clave_privada,1) <> '/' AND position('..' in clave_privada)=0 AND position(chr(92) in clave_privada)=0 AND position(':' in clave_privada)=0)
);
CREATE TABLE "relacion_tutor" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "tutor_persona_id" UUID NOT NULL,
  "menor_persona_id" UUID NOT NULL,
  "relacion" VARCHAR(80) NOT NULL,
  "estado" "EstadoRevision" NOT NULL DEFAULT 'PENDIENTE',
  "verificado_por_id" UUID,
  "verificado_en" TIMESTAMPTZ(3),
  "desde" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "hasta" TIMESTAMPTZ(3),
  "revocado_en" TIMESTAMPTZ(3),
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "relacion_tutor_ck_1" CHECK (tutor_persona_id <> menor_persona_id),
  CONSTRAINT "relacion_tutor_ck_2" CHECK (hasta IS NULL OR hasta > desde),
  CONSTRAINT "relacion_tutor_ck_3" CHECK (revocado_en IS NULL OR revocado_en >= desde),
  CONSTRAINT "relacion_tutor_ck_4" CHECK (estado <> 'VERIFICADO' OR (verificado_por_id IS NOT NULL AND verificado_en IS NOT NULL))
);
CREATE TABLE "autorizacion_parental" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "relacion_tutor_id" UUID NOT NULL,
  "finalidad" "FinalidadAval" NOT NULL,
  "alcance_detalle" TEXT NOT NULL,
  "evidencia_id" UUID NOT NULL,
  "estado" "EstadoRevision" NOT NULL DEFAULT 'PENDIENTE',
  "verificado_por_id" UUID,
  "verificado_en" TIMESTAMPTZ(3),
  "desde" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "hasta" TIMESTAMPTZ(3),
  "revocado_en" TIMESTAMPTZ(3),
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "autorizacion_parental_ck_1" CHECK (hasta IS NULL OR hasta > desde),
  CONSTRAINT "autorizacion_parental_ck_2" CHECK (revocado_en IS NULL OR revocado_en >= desde),
  CONSTRAINT "autorizacion_parental_ck_3" CHECK (estado <> 'VERIFICADO' OR (verificado_por_id IS NOT NULL AND verificado_en IS NOT NULL))
);
CREATE TABLE "contacto_emergencia" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "persona_id" UUID NOT NULL,
  "nombre_completo" VARCHAR(180) NOT NULL,
  "celular" VARCHAR(30) NOT NULL,
  "relacion" VARCHAR(80) NOT NULL,
  "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "carrera" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "codigo" VARCHAR(60) NOT NULL,
  "nombre" VARCHAR(180) NOT NULL,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "especialidad" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "codigo" VARCHAR(60) NOT NULL,
  "nombre" VARCHAR(180) NOT NULL,
  "descripcion" TEXT,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "formacion_academica" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "persona_id" UUID NOT NULL,
  "carrera_id" UUID NOT NULL,
  "institucion_formadora" VARCHAR(200) NOT NULL,
  "condicion" "CondicionAcademica" NOT NULL,
  "periodo_cursado" VARCHAR(60),
  "fecha_inicio" DATE,
  "fecha_fin" DATE,
  "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "formacion_academica_ck_1" CHECK (fecha_fin IS NULL OR fecha_inicio IS NULL OR fecha_fin >= fecha_inicio)
);
CREATE TABLE "persona_especialidad" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "persona_id" UUID NOT NULL,
  "especialidad_id" UUID NOT NULL,
  "desde" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "hasta" TIMESTAMPTZ(3),
  "revocado_en" TIMESTAMPTZ(3),
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "persona_especialidad_ck_1" CHECK (hasta IS NULL OR hasta > desde),
  CONSTRAINT "persona_especialidad_ck_2" CHECK (revocado_en IS NULL OR revocado_en >= desde)
);
CREATE TABLE "acreditacion_profesional" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "formacion_id" UUID NOT NULL,
  "especialidad_id" UUID,
  "documento_id" UUID NOT NULL,
  "titulo" VARCHAR(200) NOT NULL,
  "registro_profesional" VARCHAR(100),
  "estado" "EstadoRevision" NOT NULL DEFAULT 'PENDIENTE',
  "verificado_por_id" UUID,
  "verificado_en" TIMESTAMPTZ(3),
  "observaciones" TEXT,
  "vigente_desde" DATE,
  "vigente_hasta" DATE,
  "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "acreditacion_profesional_ck_1" CHECK (vigente_hasta IS NULL OR vigente_desde IS NULL OR vigente_hasta >= vigente_desde),
  CONSTRAINT "acreditacion_profesional_ck_2" CHECK (estado <> 'VERIFICADO' OR (verificado_por_id IS NOT NULL AND verificado_en IS NOT NULL))
);
CREATE TABLE "acceso_institucional" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "usuario_id" UUID NOT NULL,
  "institucion_id" UUID NOT NULL,
  "cargo" VARCHAR(120) NOT NULL,
  "autorizado_por_id" UUID NOT NULL,
  "motivo" TEXT NOT NULL,
  "desde" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "hasta" TIMESTAMPTZ(3),
  "revocado_en" TIMESTAMPTZ(3),
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "acceso_institucional_ck_1" CHECK (hasta IS NULL OR hasta > desde),
  CONSTRAINT "acceso_institucional_ck_2" CHECK (revocado_en IS NULL OR revocado_en >= desde),
  CONSTRAINT "acceso_institucional_ck_3" CHECK (usuario_id <> autorizado_por_id)
);
CREATE TABLE "politica_seguridad_usuario" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "usuario_id" UUID NOT NULL,
  "mfa_requerido" BOOLEAN NOT NULL DEFAULT false,
  "inactividad_minutos" INTEGER,
  "duracion_maxima_minutos" INTEGER,
  "motivo" TEXT,
  "modificado_por_id" UUID,
  "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "politica_seguridad_usuario_ck_1" CHECK (inactividad_minutos IS NULL OR inactividad_minutos > 0),
  CONSTRAINT "politica_seguridad_usuario_ck_2" CHECK (duracion_maxima_minutos IS NULL OR duracion_maxima_minutos > 0),
  CONSTRAINT "politica_seguridad_usuario_ck_3" CHECK (mfa_requerido = false OR (motivo IS NOT NULL AND modificado_por_id IS NOT NULL))
);
CREATE TABLE "identidad_oauth" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "usuario_id" UUID NOT NULL,
  "proveedor" VARCHAR(40) NOT NULL,
  "subject" VARCHAR(255) NOT NULL,
  "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "identidad_oauth_ck_1" CHECK (proveedor = 'google')
);
CREATE TABLE "sesion_usuario" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "usuario_id" UUID NOT NULL,
  "refresh_hash" VARCHAR(128) NOT NULL,
  "familia_id" UUID NOT NULL,
  "ultimo_acceso_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expira_en" TIMESTAMPTZ(3) NOT NULL,
  "revocado_en" TIMESTAMPTZ(3),
  "mfa_verificado_en" TIMESTAMPTZ(3),
  "dispositivo" VARCHAR(200),
  "reemplazada_por_id" UUID,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sesion_usuario_ck_1" CHECK (expira_en > creado_en),
  CONSTRAINT "sesion_usuario_ck_2" CHECK (revocado_en IS NULL OR revocado_en >= creado_en),
  CONSTRAINT "sesion_usuario_ck_3" CHECK (refresh_hash ~ '^[0-9a-f]{64,128}$')
);
CREATE TABLE "codigo_otp" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "usuario_id" UUID NOT NULL,
  "finalidad" "FinalidadOTP" NOT NULL,
  "destino_correo" VARCHAR(254) NOT NULL,
  "digest" VARCHAR(128) NOT NULL,
  "expira_en" TIMESTAMPTZ(3) NOT NULL,
  "consumido_en" TIMESTAMPTZ(3),
  "revocado_en" TIMESTAMPTZ(3),
  "intentos" INTEGER NOT NULL DEFAULT 0,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "codigo_otp_ck_1" CHECK (expira_en > creado_en),
  CONSTRAINT "codigo_otp_ck_2" CHECK (intentos BETWEEN 0 AND 5),
  CONSTRAINT "codigo_otp_ck_3" CHECK (digest ~ '^[0-9a-f]{64,128}$')
);
CREATE TABLE "factor_totp" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "usuario_id" UUID NOT NULL,
  "secreto_cifrado" BYTEA NOT NULL,
  "version_clave" VARCHAR(60) NOT NULL,
  "verificado_en" TIMESTAMPTZ(3),
  "revocado_en" TIMESTAMPTZ(3),
  "ultimo_paso" BIGINT,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "factor_totp_ck_1" CHECK (octet_length(secreto_cifrado) > 0)
);
CREATE TABLE "codigo_recuperacion_mfa" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "usuario_id" UUID NOT NULL,
  "digest" VARCHAR(128) NOT NULL,
  "consumido_en" TIMESTAMPTZ(3),
  "revocado_en" TIMESTAMPTZ(3),
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "codigo_recuperacion_mfa_ck_1" CHECK (digest ~ '^[0-9a-f]{64,128}$')
);
CREATE TABLE "historial_estado_usuario" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "usuario_id" UUID NOT NULL,
  "estado_anterior" "EstadoCuenta",
  "estado_nuevo" "EstadoCuenta" NOT NULL,
  "motivo" TEXT NOT NULL,
  "actor_id" UUID,
  "automatico" BOOLEAN NOT NULL DEFAULT false,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "historial_estado_usuario_ck_1" CHECK (automatico OR actor_id IS NOT NULL),
  CONSTRAINT "historial_estado_usuario_ck_2" CHECK (length(btrim(motivo)) > 0),
  CONSTRAINT "historial_estado_usuario_ck_3" CHECK (estado_anterior IS NULL OR estado_anterior <> estado_nuevo)
);
CREATE TABLE "consentimiento" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "persona_id" UUID NOT NULL,
  "actor_persona_id" UUID NOT NULL,
  "finalidad" VARCHAR(100) NOT NULL,
  "version_politica" VARCHAR(60) NOT NULL,
  "aceptado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "retirado_en" TIMESTAMPTZ(3),
  "evidencia_id" UUID,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "consentimiento_ck_1" CHECK (retirado_en IS NULL OR retirado_en >= aceptado_en)
);
CREATE TABLE "configuracion" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "clave" VARCHAR(120) NOT NULL,
  "valor" JSONB NOT NULL,
  "vigente_desde" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "vigente_hasta" TIMESTAMPTZ(3),
  "responsable_id" UUID,
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "configuracion_ck_1" CHECK (vigente_hasta IS NULL OR vigente_hasta > vigente_desde)
);
CREATE TABLE "auditoria" (
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "actor_id" UUID,
  "accion" VARCHAR(100) NOT NULL,
  "recurso" VARCHAR(80) NOT NULL,
  "recurso_id" VARCHAR(120),
  "resultado" VARCHAR(40) NOT NULL,
  "metadatos" JSONB,
  "correlacion_id" VARCHAR(100),
  "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE "persona" ADD CONSTRAINT "persona_foto_documento_id_fkey" FOREIGN KEY ("foto_documento_id") REFERENCES "documento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "persona_tipo_documento_documento_identidad_emisor_documento_key" ON "persona" ("tipo_documento", "documento_identidad", "emisor_documento");
CREATE INDEX "persona_apellidos_nombres_idx" ON "persona" ("apellidos", "nombres");
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "persona"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "usuario_persona_id_key" ON "usuario" ("persona_id");
CREATE UNIQUE INDEX "usuario_correo_key" ON "usuario" ("correo");
CREATE INDEX "usuario_estado_idx" ON "usuario" ("estado");
CREATE UNIQUE INDEX "rol_codigo_key" ON "rol" ("codigo");
CREATE UNIQUE INDEX "permiso_codigo_key" ON "permiso" ("codigo");
ALTER TABLE "rol_permiso" ADD CONSTRAINT "rol_permiso_rol_id_fkey" FOREIGN KEY ("rol_id") REFERENCES "rol"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "rol_permiso" ADD CONSTRAINT "rol_permiso_permiso_id_fkey" FOREIGN KEY ("permiso_id") REFERENCES "permiso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "rol_permiso_rol_id_permiso_id_key" ON "rol_permiso" ("rol_id", "permiso_id");
CREATE INDEX "rol_permiso_permiso_id_idx" ON "rol_permiso" ("permiso_id");
ALTER TABLE "unidad_organizacional" ADD CONSTRAINT "unidad_organizacional_padre_id_fkey" FOREIGN KEY ("padre_id") REFERENCES "unidad_organizacional"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "unidad_organizacional" ADD CONSTRAINT "unidad_organizacional_apoya_a_id_fkey" FOREIGN KEY ("apoya_a_id") REFERENCES "unidad_organizacional"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "unidad_organizacional_codigo_key" ON "unidad_organizacional" ("codigo");
CREATE INDEX "unidad_organizacional_padre_id_idx" ON "unidad_organizacional" ("padre_id");
CREATE INDEX "unidad_organizacional_apoya_a_id_idx" ON "unidad_organizacional" ("apoya_a_id");
CREATE INDEX "institucion_nombre_idx" ON "institucion" ("nombre");
CREATE INDEX "institucion_activo_idx" ON "institucion" ("activo");
ALTER TABLE "usuario_rol" ADD CONSTRAINT "usuario_rol_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "usuario_rol" ADD CONSTRAINT "usuario_rol_rol_id_fkey" FOREIGN KEY ("rol_id") REFERENCES "rol"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "usuario_rol" ADD CONSTRAINT "usuario_rol_unidad_id_fkey" FOREIGN KEY ("unidad_id") REFERENCES "unidad_organizacional"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "usuario_rol" ADD CONSTRAINT "usuario_rol_institucion_id_fkey" FOREIGN KEY ("institucion_id") REFERENCES "institucion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "usuario_rol" ADD CONSTRAINT "usuario_rol_asignado_por_id_fkey" FOREIGN KEY ("asignado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "usuario_rol_usuario_id_revocado_en_idx" ON "usuario_rol" ("usuario_id", "revocado_en");
CREATE INDEX "usuario_rol_rol_id_idx" ON "usuario_rol" ("rol_id");
CREATE INDEX "usuario_rol_unidad_id_idx" ON "usuario_rol" ("unidad_id");
CREATE INDEX "usuario_rol_institucion_id_idx" ON "usuario_rol" ("institucion_id");
ALTER TABLE "usuario_permiso" ADD CONSTRAINT "usuario_permiso_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "usuario_permiso" ADD CONSTRAINT "usuario_permiso_permiso_id_fkey" FOREIGN KEY ("permiso_id") REFERENCES "permiso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "usuario_permiso" ADD CONSTRAINT "usuario_permiso_unidad_id_fkey" FOREIGN KEY ("unidad_id") REFERENCES "unidad_organizacional"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "usuario_permiso" ADD CONSTRAINT "usuario_permiso_institucion_id_fkey" FOREIGN KEY ("institucion_id") REFERENCES "institucion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "usuario_permiso" ADD CONSTRAINT "usuario_permiso_autorizado_por_id_fkey" FOREIGN KEY ("autorizado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "usuario_permiso_usuario_id_revocado_en_idx" ON "usuario_permiso" ("usuario_id", "revocado_en");
CREATE INDEX "usuario_permiso_permiso_id_idx" ON "usuario_permiso" ("permiso_id");
CREATE INDEX "usuario_permiso_unidad_id_idx" ON "usuario_permiso" ("unidad_id");
CREATE INDEX "usuario_permiso_institucion_id_idx" ON "usuario_permiso" ("institucion_id");
CREATE UNIQUE INDEX "cargo_codigo_key" ON "cargo" ("codigo");
ALTER TABLE "asignacion_cargo" ADD CONSTRAINT "asignacion_cargo_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "persona"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "asignacion_cargo" ADD CONSTRAINT "asignacion_cargo_cargo_id_fkey" FOREIGN KEY ("cargo_id") REFERENCES "cargo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "asignacion_cargo" ADD CONSTRAINT "asignacion_cargo_unidad_id_fkey" FOREIGN KEY ("unidad_id") REFERENCES "unidad_organizacional"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "asignacion_cargo" ADD CONSTRAINT "asignacion_cargo_asignado_por_id_fkey" FOREIGN KEY ("asignado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "asignacion_cargo_persona_id_idx" ON "asignacion_cargo" ("persona_id");
CREATE INDEX "asignacion_cargo_cargo_id_idx" ON "asignacion_cargo" ("cargo_id");
CREATE INDEX "asignacion_cargo_unidad_id_idx" ON "asignacion_cargo" ("unidad_id");
ALTER TABLE "adscripcion" ADD CONSTRAINT "adscripcion_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "persona"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "adscripcion" ADD CONSTRAINT "adscripcion_unidad_id_fkey" FOREIGN KEY ("unidad_id") REFERENCES "unidad_organizacional"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "adscripcion" ADD CONSTRAINT "adscripcion_asignado_por_id_fkey" FOREIGN KEY ("asignado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "adscripcion_persona_id_idx" ON "adscripcion" ("persona_id");
CREATE INDEX "adscripcion_unidad_id_idx" ON "adscripcion" ("unidad_id");
ALTER TABLE "responsable_unidad" ADD CONSTRAINT "responsable_unidad_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "persona"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "responsable_unidad" ADD CONSTRAINT "responsable_unidad_unidad_id_fkey" FOREIGN KEY ("unidad_id") REFERENCES "unidad_organizacional"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "responsable_unidad" ADD CONSTRAINT "responsable_unidad_autorizado_por_id_fkey" FOREIGN KEY ("autorizado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "responsable_unidad_persona_id_idx" ON "responsable_unidad" ("persona_id");
CREATE INDEX "responsable_unidad_unidad_id_idx" ON "responsable_unidad" ("unidad_id");
ALTER TABLE "documento" ADD CONSTRAINT "documento_propietario_id_fkey" FOREIGN KEY ("propietario_id") REFERENCES "persona"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "documento" ADD CONSTRAINT "documento_cargado_por_id_fkey" FOREIGN KEY ("cargado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "documento_clave_privada_key" ON "documento" ("clave_privada");
CREATE INDEX "documento_propietario_id_idx" ON "documento" ("propietario_id");
CREATE INDEX "documento_estado_seguridad_idx" ON "documento" ("estado_seguridad");
ALTER TABLE "relacion_tutor" ADD CONSTRAINT "relacion_tutor_tutor_persona_id_fkey" FOREIGN KEY ("tutor_persona_id") REFERENCES "persona"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "relacion_tutor" ADD CONSTRAINT "relacion_tutor_menor_persona_id_fkey" FOREIGN KEY ("menor_persona_id") REFERENCES "persona"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "relacion_tutor" ADD CONSTRAINT "relacion_tutor_verificado_por_id_fkey" FOREIGN KEY ("verificado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "relacion_tutor_tutor_persona_id_idx" ON "relacion_tutor" ("tutor_persona_id");
CREATE INDEX "relacion_tutor_menor_persona_id_idx" ON "relacion_tutor" ("menor_persona_id");
ALTER TABLE "autorizacion_parental" ADD CONSTRAINT "autorizacion_parental_relacion_tutor_id_fkey" FOREIGN KEY ("relacion_tutor_id") REFERENCES "relacion_tutor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "autorizacion_parental" ADD CONSTRAINT "autorizacion_parental_evidencia_id_fkey" FOREIGN KEY ("evidencia_id") REFERENCES "documento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "autorizacion_parental" ADD CONSTRAINT "autorizacion_parental_verificado_por_id_fkey" FOREIGN KEY ("verificado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "autorizacion_parental_relacion_tutor_id_finalidad_idx" ON "autorizacion_parental" ("relacion_tutor_id", "finalidad");
ALTER TABLE "contacto_emergencia" ADD CONSTRAINT "contacto_emergencia_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "persona"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "contacto_emergencia_persona_id_idx" ON "contacto_emergencia" ("persona_id");
CREATE UNIQUE INDEX "carrera_codigo_key" ON "carrera" ("codigo");
CREATE UNIQUE INDEX "especialidad_codigo_key" ON "especialidad" ("codigo");
ALTER TABLE "formacion_academica" ADD CONSTRAINT "formacion_academica_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "persona"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "formacion_academica" ADD CONSTRAINT "formacion_academica_carrera_id_fkey" FOREIGN KEY ("carrera_id") REFERENCES "carrera"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "formacion_academica_persona_id_idx" ON "formacion_academica" ("persona_id");
CREATE INDEX "formacion_academica_carrera_id_idx" ON "formacion_academica" ("carrera_id");
ALTER TABLE "persona_especialidad" ADD CONSTRAINT "persona_especialidad_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "persona"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "persona_especialidad" ADD CONSTRAINT "persona_especialidad_especialidad_id_fkey" FOREIGN KEY ("especialidad_id") REFERENCES "especialidad"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "persona_especialidad_persona_id_idx" ON "persona_especialidad" ("persona_id");
CREATE INDEX "persona_especialidad_especialidad_id_idx" ON "persona_especialidad" ("especialidad_id");
ALTER TABLE "acreditacion_profesional" ADD CONSTRAINT "acreditacion_profesional_formacion_id_fkey" FOREIGN KEY ("formacion_id") REFERENCES "formacion_academica"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "acreditacion_profesional" ADD CONSTRAINT "acreditacion_profesional_especialidad_id_fkey" FOREIGN KEY ("especialidad_id") REFERENCES "especialidad"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "acreditacion_profesional" ADD CONSTRAINT "acreditacion_profesional_documento_id_fkey" FOREIGN KEY ("documento_id") REFERENCES "documento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "acreditacion_profesional" ADD CONSTRAINT "acreditacion_profesional_verificado_por_id_fkey" FOREIGN KEY ("verificado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "acreditacion_profesional_formacion_id_idx" ON "acreditacion_profesional" ("formacion_id");
CREATE INDEX "acreditacion_profesional_especialidad_id_idx" ON "acreditacion_profesional" ("especialidad_id");
CREATE INDEX "acreditacion_profesional_estado_idx" ON "acreditacion_profesional" ("estado");
ALTER TABLE "acceso_institucional" ADD CONSTRAINT "acceso_institucional_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "acceso_institucional" ADD CONSTRAINT "acceso_institucional_institucion_id_fkey" FOREIGN KEY ("institucion_id") REFERENCES "institucion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "acceso_institucional" ADD CONSTRAINT "acceso_institucional_autorizado_por_id_fkey" FOREIGN KEY ("autorizado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "acceso_institucional_usuario_id_idx" ON "acceso_institucional" ("usuario_id");
CREATE INDEX "acceso_institucional_institucion_id_idx" ON "acceso_institucional" ("institucion_id");
ALTER TABLE "politica_seguridad_usuario" ADD CONSTRAINT "politica_seguridad_usuario_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "politica_seguridad_usuario" ADD CONSTRAINT "politica_seguridad_usuario_modificado_por_id_fkey" FOREIGN KEY ("modificado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "politica_seguridad_usuario_usuario_id_key" ON "politica_seguridad_usuario" ("usuario_id");
ALTER TABLE "identidad_oauth" ADD CONSTRAINT "identidad_oauth_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "identidad_oauth_proveedor_subject_key" ON "identidad_oauth" ("proveedor", "subject");
CREATE UNIQUE INDEX "identidad_oauth_usuario_id_proveedor_key" ON "identidad_oauth" ("usuario_id", "proveedor");
ALTER TABLE "sesion_usuario" ADD CONSTRAINT "sesion_usuario_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sesion_usuario" ADD CONSTRAINT "sesion_usuario_reemplazada_por_id_fkey" FOREIGN KEY ("reemplazada_por_id") REFERENCES "sesion_usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "sesion_usuario_refresh_hash_key" ON "sesion_usuario" ("refresh_hash");
CREATE INDEX "sesion_usuario_usuario_id_revocado_en_idx" ON "sesion_usuario" ("usuario_id", "revocado_en");
CREATE INDEX "sesion_usuario_familia_id_idx" ON "sesion_usuario" ("familia_id");
ALTER TABLE "codigo_otp" ADD CONSTRAINT "codigo_otp_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "codigo_otp_usuario_id_finalidad_expira_en_idx" ON "codigo_otp" ("usuario_id", "finalidad", "expira_en");
ALTER TABLE "factor_totp" ADD CONSTRAINT "factor_totp_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "factor_totp_usuario_id_idx" ON "factor_totp" ("usuario_id");
ALTER TABLE "codigo_recuperacion_mfa" ADD CONSTRAINT "codigo_recuperacion_mfa_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "codigo_recuperacion_mfa_digest_key" ON "codigo_recuperacion_mfa" ("digest");
CREATE INDEX "codigo_recuperacion_mfa_usuario_id_idx" ON "codigo_recuperacion_mfa" ("usuario_id");
ALTER TABLE "historial_estado_usuario" ADD CONSTRAINT "historial_estado_usuario_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "historial_estado_usuario" ADD CONSTRAINT "historial_estado_usuario_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "historial_estado_usuario_usuario_id_creado_en_idx" ON "historial_estado_usuario" ("usuario_id", "creado_en");
ALTER TABLE "consentimiento" ADD CONSTRAINT "consentimiento_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "persona"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "consentimiento" ADD CONSTRAINT "consentimiento_actor_persona_id_fkey" FOREIGN KEY ("actor_persona_id") REFERENCES "persona"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "consentimiento" ADD CONSTRAINT "consentimiento_evidencia_id_fkey" FOREIGN KEY ("evidencia_id") REFERENCES "documento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "consentimiento_persona_id_finalidad_idx" ON "consentimiento" ("persona_id", "finalidad");
ALTER TABLE "configuracion" ADD CONSTRAINT "configuracion_responsable_id_fkey" FOREIGN KEY ("responsable_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "configuracion_clave_vigente_desde_key" ON "configuracion" ("clave", "vigente_desde");
CREATE INDEX "configuracion_clave_idx" ON "configuracion" ("clave");
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "auditoria_actor_id_creado_en_idx" ON "auditoria" ("actor_id", "creado_en");
CREATE INDEX "auditoria_recurso_recurso_id_idx" ON "auditoria" ("recurso", "recurso_id");
CREATE INDEX "auditoria_creado_en_idx" ON "auditoria" ("creado_en");

-- Preserve history; prevent duplicate open grants (NULLs compare equal).
CREATE UNIQUE INDEX usuario_rol_open_key ON usuario_rol (usuario_id, rol_id, alcance, unidad_id, institucion_id, origen, origen_referencia) NULLS NOT DISTINCT WHERE hasta IS NULL AND revocado_en IS NULL;
CREATE UNIQUE INDEX usuario_permiso_open_key ON usuario_permiso (usuario_id, permiso_id, alcance, unidad_id, institucion_id) NULLS NOT DISTINCT WHERE hasta IS NULL AND revocado_en IS NULL;
CREATE UNIQUE INDEX adscripcion_open_key ON adscripcion (persona_id, unidad_id) WHERE hasta IS NULL AND revocado_en IS NULL;
CREATE UNIQUE INDEX responsable_unidad_open_key ON responsable_unidad (persona_id, unidad_id) WHERE hasta IS NULL AND revocado_en IS NULL;
CREATE UNIQUE INDEX asignacion_cargo_open_key ON asignacion_cargo (persona_id, cargo_id, unidad_id) NULLS NOT DISTINCT WHERE hasta IS NULL AND revocado_en IS NULL;
CREATE UNIQUE INDEX relacion_tutor_open_key ON relacion_tutor (tutor_persona_id, menor_persona_id) WHERE hasta IS NULL AND revocado_en IS NULL;
CREATE UNIQUE INDEX persona_especialidad_open_key ON persona_especialidad (persona_id, especialidad_id) WHERE hasta IS NULL AND revocado_en IS NULL;
CREATE UNIQUE INDEX acceso_institucional_open_key ON acceso_institucional (usuario_id, institucion_id) WHERE hasta IS NULL AND revocado_en IS NULL;
CREATE UNIQUE INDEX factor_totp_open_key ON factor_totp (usuario_id) WHERE revocado_en IS NULL;
CREATE UNIQUE INDEX configuracion_open_key ON configuracion (clave) WHERE vigente_hasta IS NULL;
-- Protect the organizational hierarchy from cycles, including concurrent writes.
CREATE FUNCTION ccdb_guard_unit_cycle() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(12001);
  IF NEW.padre_id IS NOT NULL AND EXISTS (
    WITH RECURSIVE ancestors(id, padre_id) AS (
      SELECT id, padre_id FROM unidad_organizacional WHERE id=NEW.padre_id
      UNION
      SELECT u.id,u.padre_id FROM unidad_organizacional u JOIN ancestors a ON u.id=a.padre_id
    ) SELECT 1 FROM ancestors WHERE id=NEW.id
  ) THEN RAISE EXCEPTION 'Ciclo organizacional' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER ccdb_unit_cycle BEFORE INSERT OR UPDATE OF padre_id ON unidad_organizacional FOR EACH ROW EXECUTE FUNCTION ccdb_guard_unit_cycle();
-- Account age uses a date comparison (not a stale CHECK using current_date).
CREATE FUNCTION ccdb_guard_account_age() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE birth DATE;
BEGIN
  SELECT fecha_nacimiento INTO birth FROM persona WHERE id=NEW.persona_id FOR UPDATE;
  IF birth IS NULL OR birth > (CURRENT_DATE - interval '13 years')::date THEN
    RAISE EXCEPTION 'Cuenta propia requiere fecha de nacimiento y edad >= 13' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER ccdb_account_age BEFORE INSERT OR UPDATE OF persona_id ON usuario FOR EACH ROW EXECUTE FUNCTION ccdb_guard_account_age();
CREATE FUNCTION ccdb_guard_person_age() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.fecha_nacimiento IS NULL OR NEW.fecha_nacimiento > (CURRENT_DATE - interval '13 years')::date)
     AND EXISTS (SELECT 1 FROM usuario WHERE persona_id=NEW.id) THEN
    RAISE EXCEPTION 'Fecha incompatible con cuenta propia' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER ccdb_person_age BEFORE UPDATE OF fecha_nacimiento ON persona FOR EACH ROW EXECUTE FUNCTION ccdb_guard_person_age();
-- Do not self-verify professional credentials; require a titled formation and safe document.
CREATE FUNCTION ccdb_guard_accreditation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.estado='VERIFICADO' AND NOT EXISTS (
    SELECT 1 FROM formacion_academica f JOIN usuario u ON u.id=NEW.verificado_por_id
    JOIN documento d ON d.id=NEW.documento_id
    WHERE f.id=NEW.formacion_id AND f.condicion='TITULADO' AND f.persona_id<>u.persona_id
      AND d.propietario_id=f.persona_id AND d.estado_seguridad='SEGURO' AND d.eliminado_en IS NULL
      AND d.mime='application/pdf'
  ) THEN RAISE EXCEPTION 'Acreditacion no verificable' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER ccdb_accreditation BEFORE INSERT OR UPDATE ON acreditacion_profesional FOR EACH ROW EXECUTE FUNCTION ccdb_guard_accreditation();
-- A public registration may never introduce an internal role.
CREATE FUNCTION ccdb_guard_role_grant() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE role_code TEXT;
BEGIN
  SELECT codigo INTO role_code FROM rol WHERE id=NEW.rol_id;
  IF NEW.origen='REGISTRO_PUBLICO' AND
     (role_code IS DISTINCT FROM 'EXTERNAL_USER' OR NEW.alcance <> 'PROPIO' OR NEW.asignado_por_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Concesion publica no autorizada' USING ERRCODE='23514';
  END IF;
  IF role_code='INSTITUTION_REP' AND NEW.alcance <> 'INSTITUCION' THEN
    RAISE EXCEPTION 'Representante requiere institucion' USING ERRCODE='23514';
  END IF;
  IF role_code='AREA_MANAGER' AND NEW.alcance <> 'AREA' THEN
    RAISE EXCEPTION 'Encargado requiere area' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER ccdb_role_grant BEFORE INSERT OR UPDATE ON usuario_rol FOR EACH ROW EXECUTE FUNCTION ccdb_guard_role_grant();
CREATE FUNCTION ccdb_guard_individual_permission() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM permiso p WHERE p.id=NEW.permiso_id AND p.alcance=NEW.alcance) THEN
    RAISE EXCEPTION 'Alcance de permiso incompatible' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER ccdb_individual_permission BEFORE INSERT OR UPDATE ON usuario_permiso FOR EACH ROW EXECUTE FUNCTION ccdb_guard_individual_permission();
COMMIT;
