import { PrismaClient } from '../generated/prisma/client';

const prisma = new PrismaClient();

async function main() {
  const existingRestaurant = await prisma.restaurant.findFirst();

  if (existingRestaurant) {
    console.log("Seed déjà exécutée.");
    return;
  }

  const restaurant = await prisma.restaurant.create({
    data: {
      menuOptions: {
        drink: ['Eau', 'Jus de pomme', 'Soda'],
        starter: ['Salade composée', 'Soupe du jour'],
        mainCourse: ['Poulet rôti', 'Risotto aux légumes'],
        dessert: ['Tarte aux pommes', 'Mousse au chocolat'],
      },
    },
  });

  await prisma.table.createMany({
    data: [
      { maxNumberOfGuests: 2, restaurantId: restaurant.id },
      { maxNumberOfGuests: 4, restaurantId: restaurant.id },
      { maxNumberOfGuests: 4, restaurantId: restaurant.id },
      { maxNumberOfGuests: 6, restaurantId: restaurant.id },
    ],
  });

  console.log("Données initiales créées !");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });