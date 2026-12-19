-- Transaction rolls back all synthetic test records.
BEGIN;
DO $$
DECLARE p UUID; u UUID; child UUID; r UUID; area UUID; dir UUID; sec UUID;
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
END $$;
ROLLBACK;
