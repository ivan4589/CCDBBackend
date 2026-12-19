-- Transaction rolls back all synthetic test records.
BEGIN;
DO $$
DECLARE p UUID; u UUID; child UUID; r UUID; privileged UUID; dir UUID; sec UUID; p2 UUID; u2 UUID; doc UUID; formation UUID; career UUID;
BEGIN
  IF (SELECT count(*) FROM rol WHERE codigo IN ('SUPER_ADMIN','ADMIN','AREA_MANAGER','VOLUNTEER','EXTERNAL_USER','INSTITUTION_REP') AND protegido) <> 6 THEN RAISE EXCEPTION 'Missing roles'; END IF;
  IF (SELECT count(*) FROM unidad_organizacional WHERE codigo IN ('DIR','SEC','COM','RH','CON','FOR','PRO')) <> 7 THEN RAISE EXCEPTION 'Missing organization'; END IF;
  IF EXISTS (SELECT 1 FROM rol_permiso rp JOIN permiso pe ON pe.id=rp.permiso_id WHERE pe.requiere_direccion) THEN RAISE EXCEPTION 'Director rights granted by role'; END IF;
  IF EXISTS (SELECT 1 FROM rol_permiso rp JOIN permiso pe ON pe.id=rp.permiso_id JOIN rol ro ON ro.id=rp.rol_id WHERE ro.codigo='SUPER_ADMIN' AND pe.codigo='clinical.notes.read') THEN RAISE EXCEPTION 'Clinical access granted to superadmin'; END IF;
  INSERT INTO persona(nombres,apellidos,fecha_nacimiento) VALUES ('Test','Adult',CURRENT_DATE-interval '25 years') RETURNING id INTO p;
  INSERT INTO persona(nombres,apellidos,fecha_nacimiento) VALUES ('Test','Minor',CURRENT_DATE-interval '10 years') RETURNING id INTO child;
  INSERT INTO usuario(persona_id,correo) VALUES (p, 'phase2-'||p||'@example.invalid') RETURNING id INTO u;
  BEGIN
    INSERT INTO usuario(persona_id,correo) VALUES (child,'minor-'||child||'@example.invalid');
    RAISE EXCEPTION 'Underage accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE usuario SET estado='ACTIVO' WHERE id=u;
    RAISE EXCEPTION 'Unverified active account accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE usuario SET correo=upper(correo) WHERE id=u;
    RAISE EXCEPTION 'Non-normalized email accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  SELECT id INTO r FROM rol WHERE codigo='EXTERNAL_USER';
  INSERT INTO usuario_rol(usuario_id,rol_id,alcance,origen) VALUES (u,r,'PROPIO','REGISTRO_PUBLICO');
  BEGIN
    INSERT INTO usuario_rol(usuario_id,rol_id,alcance,origen) VALUES (u,r,'PROPIO','REGISTRO_PUBLICO');
    RAISE EXCEPTION 'Duplicate grant accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    INSERT INTO usuario_rol(usuario_id,rol_id,alcance,origen) VALUES (u,r,'AREA','REGISTRO_PUBLICO');
    RAISE EXCEPTION 'Invalid scope accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  SELECT id INTO privileged FROM rol WHERE codigo='SUPER_ADMIN';
  BEGIN
    INSERT INTO usuario_rol(usuario_id,rol_id,alcance,origen) VALUES (u,privileged,'PROPIO','REGISTRO_PUBLICO');
    RAISE EXCEPTION 'Public escalation accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  INSERT INTO persona(nombres,apellidos,fecha_nacimiento) VALUES ('Test','Verifier',CURRENT_DATE-interval '30 years') RETURNING id INTO p2;
  BEGIN
    INSERT INTO usuario(persona_id,correo) SELECT p2,correo FROM usuario WHERE id=u;
    RAISE EXCEPTION 'Duplicate email accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  INSERT INTO usuario(persona_id,correo) VALUES(p2,'verifier-'||p2||'@example.invalid') RETURNING id INTO u2;
  BEGIN
    UPDATE usuario SET contrasena_hash='plaintext' WHERE id=u;
    RAISE EXCEPTION 'Plain password accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  SELECT id INTO career FROM carrera WHERE codigo='PSICOLOGIA';
  INSERT INTO formacion_academica(persona_id,carrera_id,institucion_formadora,condicion)
    VALUES(p,career,'Test University','TITULADO') RETURNING id INTO formation;
  INSERT INTO documento(propietario_id,clave_privada,nombre_original,mime,tamano_bytes,sha256,estado_seguridad,contexto)
    VALUES(p,'test/'||p||'.pdf','test.pdf','application/pdf',100,repeat('a',64),'SEGURO','ACREDITACION') RETURNING id INTO doc;
  BEGIN
    INSERT INTO acreditacion_profesional(formacion_id,documento_id,titulo,estado,verificado_por_id,verificado_en)
      VALUES(formation,doc,'Test title','VERIFICADO',u,now());
    RAISE EXCEPTION 'Self verification accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  INSERT INTO acreditacion_profesional(formacion_id,documento_id,titulo,estado,verificado_por_id,verificado_en)
    VALUES(formation,doc,'Test title','VERIFICADO',u2,now());
  INSERT INTO relacion_tutor(tutor_persona_id,menor_persona_id,relacion) VALUES(p,child,'Padre');
  BEGIN
    INSERT INTO relacion_tutor(tutor_persona_id,menor_persona_id,relacion) VALUES(p,p,'Self');
    RAISE EXCEPTION 'Self tutor accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  SELECT id INTO dir FROM unidad_organizacional WHERE codigo='DIR';
  SELECT id INTO sec FROM unidad_organizacional WHERE codigo='SEC';
  BEGIN
    UPDATE unidad_organizacional SET padre_id=sec WHERE id=dir;
    RAISE EXCEPTION 'Cycle accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    DELETE FROM persona WHERE id=p;
    RAISE EXCEPTION 'Destructive deletion accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
  RAISE NOTICE 'M01 integrity tests passed';
END; $$;
ROLLBACK;
