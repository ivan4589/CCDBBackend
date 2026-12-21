CREATE SCHEMA IF NOT EXISTS ccdb_demo;
CREATE TABLE ccdb_demo.enrollment (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), requester_id uuid NOT NULL REFERENCES public.usuario(id), participant_id uuid NOT NULL REFERENCES public.persona(id), tutor_id uuid REFERENCES public.relacion_tutor(id), course text NOT NULL, consent_at timestamptz, state text NOT NULL DEFAULT 'PENDIENTE' CHECK(state IN ('PENDIENTE','CONFIRMADA')), reviewed_by uuid REFERENCES public.usuario(id), created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz, UNIQUE(participant_id,course)
);
CREATE TABLE ccdb_demo.application (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), requester_id uuid NOT NULL REFERENCES public.usuario(id), call_code text NOT NULL, modality text NOT NULL CHECK(modality IN ('VOLUNTARIO','PASANTE_PRACTICANTE','MODALIDAD_TITULACION')), state text NOT NULL DEFAULT 'ENVIADA' CHECK(state IN ('ENVIADA','APROBADA','INCORPORADA')), reviewed_by uuid REFERENCES public.usuario(id), incorporated_by uuid REFERENCES public.usuario(id), area_id uuid REFERENCES public.unidad_organizacional(id), unit_id uuid REFERENCES public.unidad_organizacional(id), cargo_id uuid REFERENCES public.cargo(id), supervisor_id uuid REFERENCES public.usuario(id), created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz, incorporated_at timestamptz, UNIQUE(requester_id,call_code)
);
CREATE TABLE ccdb_demo.application_document (
 application_id uuid NOT NULL REFERENCES ccdb_demo.application(id), requirement text NOT NULL CHECK(requirement IN ('carta','ci','cv','croquis')), document_id uuid NOT NULL UNIQUE REFERENCES public.documento(id), PRIMARY KEY(application_id,requirement)
);
