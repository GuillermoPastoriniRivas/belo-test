import { pesosACentavos } from '../src/domain/money.js';
import { cerrarConexion, prisma } from '../src/infrastructure/prisma/client.js';

const USUARIOS_DE_EJEMPLO = [
  { name: 'Ana Gómez', email: 'ana@belo.app', balance: pesosACentavos('150000.00') },
  { name: 'Bruno Díaz', email: 'bruno@belo.app', balance: pesosACentavos('80000.00') },
  { name: 'Carla Ruiz', email: 'carla@belo.app', balance: pesosACentavos('45000.50') },
  { name: 'Diego Sosa', email: 'diego@belo.app', balance: pesosACentavos('0.00') },
];

async function main(): Promise<void> {
  for (const usuario of USUARIOS_DE_EJEMPLO) {
    await prisma.user.upsert({
      where: { email: usuario.email },
      update: {},
      create: usuario,
    });
  }

  const usuarios = await prisma.user.findMany({ orderBy: { createdAt: 'asc' } });

  console.log(`Seed listo. ${usuarios.length} usuarios:`);
  for (const usuario of usuarios) {
    console.log(`  ${usuario.id}  ${usuario.email.padEnd(18)} $${usuario.balance / 100n}`);
  }
}

main()
  .then(cerrarConexion)
  .catch(async (error: unknown) => {
    console.error(error);
    await cerrarConexion();
    process.exit(1);
  });
