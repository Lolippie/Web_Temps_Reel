import { PrismaClient, Role } from '../generated/prisma/client';
import {
  SEED_BANNED_WORDS,
  SEED_MENU,
  SEED_STAFF,
  SEED_TABLES,
} from './seed-data';

const prisma = new PrismaClient();

const ROLE_TO_DB = { waiter: Role.WAITER, cook: Role.COOK } as const;

/**
 * Données de départ : restaurant et menu, équipe (serveurs, cuisiniers et
 * leurs postes), salle (tables et zones des serveurs), mots bannis du chat.
 *
 * La seed est lancée à chaque démarrage du conteneur : elle ne fait rien si
 * le restaurant existe déjà, pour ne jamais écraser les données en place.
 */
async function main() {
  const existingRestaurant = await prisma.restaurant.findFirst();
  if (existingRestaurant) {
    console.log('Seed déjà exécutée.');
    return;
  }

  await prisma.$transaction(async (tx) => {
    const restaurant = await tx.restaurant.create({
      data: { menuOptions: SEED_MENU },
    });

    const staffIds = new Map<string, string>();
    for (const member of SEED_STAFF) {
      const user = await tx.user.create({
        data: {
          firstName: member.firstName,
          lastName: member.lastName,
          role: ROLE_TO_DB[member.role],
          categories: member.categories,
        },
      });
      staffIds.set(`${member.firstName} ${member.lastName}`, user.id);
    }

    await tx.table.createMany({
      data: SEED_TABLES.map((table) => {
        const waiterId = table.waiter ? staffIds.get(table.waiter) : null;
        if (table.waiter && !waiterId) {
          throw new Error(
            `Seed : serveur « ${table.waiter} » introuvable pour la table ${table.number}.`,
          );
        }
        return {
          number: table.number,
          maxNumberOfGuests: table.maxNumberOfGuests,
          waiterId: waiterId ?? null,
          restaurantId: restaurant.id,
        };
      }),
    });

    await tx.bannedWord.createMany({
      data: SEED_BANNED_WORDS.map((word) => ({ word })),
      skipDuplicates: true,
    });
  });

  console.log(
    `Données initiales créées : ${SEED_TABLES.length} tables, ${SEED_STAFF.length} membres du personnel, ${SEED_BANNED_WORDS.length} mots bannis.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
