require('dotenv/config');

const { DatabaseService } = require(
  '../dist/infrastructure/database.service.js'
);

const { validateLocalEnvironment } = require(
  '../dist/config/local-environment.js'
);

async function main() {
  validateLocalEnvironment(process.env);

  if (process.env.NODE_ENV !== 'development') {
    throw new Error('Solo permitido en desarrollo local');
  }

  const database = new DatabaseService();

  const accounts = [
    {
      key: 'administrador',
      name: 'Administrador',
      role: 'ADMIN',
      scope: 'GLOBAL'
    },
    {
      key: 'director',
      name: 'Director',
      role: 'EXTERNAL_USER',
      scope: 'PROPIO',
      director: true
    },
    {
      key: 'encargado',
      name: 'Encargado',
      role: 'AREA_MANAGER',
      scope: 'AREA'
    },
    {
      key: 'voluntario',
      name: 'Voluntario',
      role: 'VOLUNTEER',
      scope: 'PROPIO',
      modality: 'RH_VOL'
    },
    {
      key: 'pasante',
      name: 'Pasante',
      role: 'VOLUNTEER',
      scope: 'PROPIO',
      modality: 'RH_PRA'
    },
    {
      key: 'titulacion',
      name: 'Titulacion',
      role: 'VOLUNTEER',
      scope: 'PROPIO',
      modality: 'RH_MOD'
    },
    {
      key: 'representante',
      name: 'Representante',
      role: 'INSTITUTION_REP',
      scope: 'INSTITUCION'
    },
    {
      key: 'externo',
      name: 'Usuario Externo',
      role: 'EXTERNAL_USER',
      scope: 'PROPIO'
    }
  ];

  try {
    const db = await database.getClient();
    const argon = await import('argon2');

    const now = new Date();

    const active = {
      revocado_en: null,
      desde: { lte: now },
      OR: [
        { hasta: null },
        { hasta: { gt: now } }
      ]
    };

    const superAdmin = await db.usuarioRol.findFirst({
      where: {
        ...active,
        alcance: 'GLOBAL',
        rel_rol_id: {
          codigo: 'SUPER_ADMIN',
          activo: true
        },
        rel_usuario_id: {
          estado: 'ACTIVO'
        }
      }
    });

    if (!superAdmin) {
      throw new Error('No existe un superadministrador activo');
    }

    const actor = superAdmin.usuario_id;
    const password = process.env.CCDB_TEST_PASSWORD;
    if (!password || password.length < 16) {
      throw new Error('Define CCDB_TEST_PASSWORD con al menos 16 caracteres');
    }

    const hash = await argon.hash(password, {
      type: argon.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1
    });

    for (const account of accounts) {
      const correo =
        'roles.ccdb.' + account.key + '@example.invalid';

      const existing = await db.usuario.findUnique({
        where: { correo }
      });

      if (existing) {
        console.log('EXISTENTE:', correo);
        continue;
      }

      await db.$transaction(async t => {
        await t.$queryRawUnsafe(
          'SELECT pg_advisory_xact_lock(12004)::text'
        );

        const person = await t.persona.create({
          data: {
            nombres: account.name,
            apellidos: 'PRUEBA CCDB',
            fecha_nacimiento:
              new Date('1990-01-01T00:00:00Z')
          }
        });

        const user = await t.usuario.create({
          data: {
            persona_id: person.id,
            correo,
            contrasena_hash: hash,
            correo_verificado_en: new Date(),
            estado: 'ACTIVO'
          }
        });

        const role = await t.rol.findUniqueOrThrow({
          where: { codigo: account.role }
        });

        const grant = {
          usuario_id: user.id,
          rol_id: role.id,
          alcance: account.scope,
          origen: 'ADMINISTRATIVO',
          asignado_por_id: actor,
          motivo: 'Prueba local independiente de roles M01'
        };

        if (account.modality) {
          const unit =
            await t.unidadOrganizacional.findUniqueOrThrow({
              where: { codigo: account.modality }
            });

          const membership = await t.adscripcion.create({
            data: {
              persona_id: person.id,
              unidad_id: unit.id,
              asignado_por_id: actor,
              motivo: 'Modalidad de prueba M01'
            }
          });

          grant.origen = 'VINCULACION';
          grant.origen_referencia = membership.id;
        }

        if (account.scope === 'AREA') {
          const area =
            await t.unidadOrganizacional.findUniqueOrThrow({
              where: { codigo: 'FOR' }
            });

          const cargo = await t.cargo.findUniqueOrThrow({
            where: { codigo: 'ENCARGADO_AREA' }
          });

          const occupied = await t.asignacionCargo.findFirst({
            where: {
              cargo_id: cargo.id,
              unidad_id: area.id,
              ...active
            }
          });

          grant.unidad_id = area.id;

          if (!occupied) {
            const assignment =
              await t.asignacionCargo.create({
                data: {
                  persona_id: person.id,
                  cargo_id: cargo.id,
                  unidad_id: area.id,
                  asignado_por_id: actor,
                  motivo: 'Encargado de prueba M01'
                }
              });

            grant.origen = 'VINCULACION';
            grant.origen_referencia = assignment.id;
          } else {
            console.log(
              'Area ocupada: se prueba solo el rol AREA_MANAGER'
            );
          }
        }

        if (account.scope === 'INSTITUCION') {
          const institution = await t.institucion.create({
            data: {
              nombre: 'COLEGIO FICTICIO PRUEBA CCDB',
              tipo: 'UNIDAD_EDUCATIVA',
              activo: true
            }
          });

          const access = await t.accesoInstitucional.create({
            data: {
              usuario_id: user.id,
              institucion_id: institution.id,
              cargo: 'Representante de prueba',
              autorizado_por_id: actor,
              motivo: 'Prueba local M01'
            }
          });

          grant.institucion_id = institution.id;
          grant.origen = 'INSTITUCIONAL';
          grant.origen_referencia = access.id;
        }

        await t.usuarioRol.create({
          data: grant
        });

        if (account.director) {
          const cargo = await t.cargo.findUniqueOrThrow({
            where: { codigo: 'DIRECTOR' }
          });

          const existingDirector =
            await t.asignacionCargo.findFirst({
              where: {
                cargo_id: cargo.id,
                ...active
              }
            });

          if (!existingDirector) {
            const unit =
              await t.unidadOrganizacional.findUniqueOrThrow({
                where: { codigo: 'DIR' }
              });

            await t.asignacionCargo.create({
              data: {
                persona_id: person.id,
                cargo_id: cargo.id,
                unidad_id: unit.id,
                asignado_por_id: actor,
                motivo: 'Direccion ficticia de prueba M01'
              }
            });

            await t.politicaSeguridadUsuario.create({
              data: {
                usuario_id: user.id,
                mfa_requerido: true,
                motivo: 'Cargo Direccion de prueba',
                modificado_por_id: actor
              }
            });
          } else {
            console.log(
              'Ya existe Direccion. Se conserva el director actual.'
            );
          }
        }

        await t.auditoria.create({
          data: {
            actor_id: actor,
            accion: 'demo.roles.seed',
            recurso: 'usuario',
            recurso_id: user.id,
            resultado: 'OK'
          }
        });
      });

      console.log('CREADO:', correo);
    }

    console.log('Proceso terminado.');

  } finally {
    await database.onModuleDestroy();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
