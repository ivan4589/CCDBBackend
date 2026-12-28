CREATE TABLE m02_programa (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unidad_id uuid NOT NULL REFERENCES unidad_organizacional(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  creado_por_id uuid NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  nombre text NOT NULL,
  descripcion text,
  estado text NOT NULL DEFAULT 'BORRADOR',
  publicado boolean NOT NULL DEFAULT false,
  creado_en timestamptz(3) NOT NULL DEFAULT now(),
  CHECK (estado IN ('BORRADOR','EN_REVISION','APROBADO','ACTIVO','SUSPENDIDO','FINALIZADO','CANCELADO')),
  CHECK (NOT publicado OR estado = 'ACTIVO')
);

CREATE INDEX m02_programa_unidad_id_idx ON m02_programa (unidad_id);

CREATE INDEX m02_programa_creado_por_id_idx ON m02_programa (creado_por_id);

CREATE TABLE m02_participacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  persona_id uuid NOT NULL REFERENCES persona(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  unidad_id uuid NOT NULL REFERENCES unidad_organizacional(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  modalidad_id uuid NOT NULL REFERENCES unidad_organizacional(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  responsable_id uuid NOT NULL REFERENCES persona(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  desde timestamptz(3) NOT NULL,
  hasta timestamptz(3),
  horas_requeridas integer,
  estado text NOT NULL DEFAULT 'PENDIENTE',
  motivo text NOT NULL,
  creado_por_id uuid NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  adscripcion_id uuid REFERENCES adscripcion(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  creado_en timestamptz(3) NOT NULL DEFAULT now(),
  CHECK (hasta IS NULL OR hasta > desde),
  CHECK (horas_requeridas IS NULL OR horas_requeridas >= 0),
  CHECK (estado IN ('PENDIENTE','ACTIVA','SUSPENDIDA','FINALIZADA','DESVINCULADA','CANCELADA'))
);

CREATE INDEX m02_participacion_persona_id_idx ON m02_participacion (persona_id);

CREATE INDEX m02_participacion_unidad_id_idx ON m02_participacion (unidad_id);

CREATE INDEX m02_participacion_modalidad_id_idx ON m02_participacion (modalidad_id);

CREATE INDEX m02_participacion_responsable_id_idx ON m02_participacion (responsable_id);

CREATE INDEX m02_participacion_creado_por_id_idx ON m02_participacion (creado_por_id);

CREATE INDEX m02_participacion_adscripcion_id_idx ON m02_participacion (adscripcion_id);

CREATE TABLE m02_asignacion_programa (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participacion_id uuid NOT NULL REFERENCES m02_participacion(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  programa_id uuid NOT NULL REFERENCES m02_programa(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  funcion text NOT NULL,
  desde timestamptz(3) NOT NULL,
  hasta timestamptz(3),
  revocado_en timestamptz(3),
  creado_en timestamptz(3) NOT NULL DEFAULT now(),
  CHECK (hasta IS NULL OR hasta > desde)
);

CREATE INDEX m02_asignacion_programa_participacion_id_idx ON m02_asignacion_programa (participacion_id);

CREATE INDEX m02_asignacion_programa_programa_id_idx ON m02_asignacion_programa (programa_id);

CREATE TABLE m02_asignacion_externa (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asignacion_id uuid NOT NULL REFERENCES m02_asignacion_programa(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  institucion_id uuid NOT NULL REFERENCES institucion(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  documento_id uuid NOT NULL REFERENCES documento(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  desde timestamptz(3) NOT NULL,
  hasta timestamptz(3) NOT NULL,
  revocado_en timestamptz(3),
  creado_en timestamptz(3) NOT NULL DEFAULT now(),
  CHECK (hasta IS NULL OR hasta > desde)
);

CREATE INDEX m02_asignacion_externa_asignacion_id_idx ON m02_asignacion_externa (asignacion_id);

CREATE INDEX m02_asignacion_externa_institucion_id_idx ON m02_asignacion_externa (institucion_id);

CREATE INDEX m02_asignacion_externa_documento_id_idx ON m02_asignacion_externa (documento_id);

CREATE TABLE m02_supervision (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participacion_id uuid NOT NULL REFERENCES m02_participacion(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  supervisor_id uuid NOT NULL REFERENCES persona(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  asignacion_externa_id uuid REFERENCES m02_asignacion_externa(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  tipo text NOT NULL,
  desde timestamptz(3) NOT NULL,
  hasta timestamptz(3),
  estado text NOT NULL DEFAULT 'PENDIENTE',
  creado_en timestamptz(3) NOT NULL DEFAULT now(),
  CHECK (hasta IS NULL OR hasta > desde)
);

CREATE INDEX m02_supervision_participacion_id_idx ON m02_supervision (participacion_id);

CREATE INDEX m02_supervision_supervisor_id_idx ON m02_supervision (supervisor_id);

CREATE INDEX m02_supervision_asignacion_externa_id_idx ON m02_supervision (asignacion_externa_id);

CREATE TABLE m02_trabajo_titulacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL,
  tipo text NOT NULL,
  institucion_id uuid NOT NULL REFERENCES institucion(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  creado_por_id uuid NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  creado_en timestamptz(3) NOT NULL DEFAULT now()
);

CREATE INDEX m02_trabajo_titulacion_institucion_id_idx ON m02_trabajo_titulacion (institucion_id);

CREATE INDEX m02_trabajo_titulacion_creado_por_id_idx ON m02_trabajo_titulacion (creado_por_id);

CREATE TABLE m02_integrante (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trabajo_id uuid NOT NULL REFERENCES m02_trabajo_titulacion(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  participacion_id uuid NOT NULL REFERENCES m02_participacion(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  desde timestamptz(3) NOT NULL,
  hasta timestamptz(3),
  creado_en timestamptz(3) NOT NULL DEFAULT now(),
  CHECK (hasta IS NULL OR hasta > desde)
);

CREATE INDEX m02_integrante_trabajo_id_idx ON m02_integrante (trabajo_id);

CREATE INDEX m02_integrante_participacion_id_idx ON m02_integrante (participacion_id);

CREATE TABLE m02_solicitud (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participacion_id uuid REFERENCES m02_participacion(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  solicitante_id uuid NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  tipo text NOT NULL,
  motivo text NOT NULL,
  estado text NOT NULL DEFAULT 'BORRADOR',
  decision_por_id uuid REFERENCES usuario(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  decision_en timestamptz(3),
  observacion text,
  creado_en timestamptz(3) NOT NULL DEFAULT now()
);

CREATE INDEX m02_solicitud_participacion_id_idx ON m02_solicitud (participacion_id);

CREATE INDEX m02_solicitud_solicitante_id_idx ON m02_solicitud (solicitante_id);

CREATE INDEX m02_solicitud_decision_por_id_idx ON m02_solicitud (decision_por_id);

CREATE TABLE m02_evento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participacion_id uuid REFERENCES m02_participacion(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  actor_id uuid NOT NULL REFERENCES usuario(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  tipo text NOT NULL,
  recurso_id uuid NOT NULL,
  datos jsonb NOT NULL,
  creado_en timestamptz(3) NOT NULL DEFAULT now()
);

CREATE INDEX m02_evento_participacion_id_idx ON m02_evento (participacion_id);

CREATE INDEX m02_evento_actor_id_idx ON m02_evento (actor_id);

CREATE UNIQUE INDEX m02_participacion_vigente ON m02_participacion(persona_id, modalidad_id) WHERE estado IN ('ACTIVA','SUSPENDIDA');

CREATE UNIQUE INDEX m02_asignacion_programa_vigente ON m02_asignacion_programa(participacion_id, programa_id, funcion) WHERE revocado_en IS NULL AND hasta IS NULL;
