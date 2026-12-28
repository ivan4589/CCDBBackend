require('dotenv/config');

const { DatabaseService } = require(
  '../dist/infrastructure/database.service.js'
);

async function main() {
  const database = new DatabaseService();

  try {
    const db = await database.getClient();

    const connection = await db.$queryRawUnsafe(
      'SELECT current_database() AS base, current_schema() AS esquema, inet_server_addr()::text AS servidor, inet_server_port() AS puerto'
    );

    console.log('CONEXION PRISMA:');
    console.table(connection);

    const users = await db.usuario.findMany({
      where: {
        correo: {
          startsWith: 'roles.ccdb.'
        }
      },
      select: {
        correo: true,
        estado: true
      }
    });

    console.log('CUENTAS DE PRUEBA:');
    console.table(users);
    console.log('TOTAL:', users.length);

  } finally {
    await database.onModuleDestroy();
  }
}

main().catch(console.error);
