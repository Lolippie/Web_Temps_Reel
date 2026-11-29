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
        drink: [
          { name: 'Eau', ingredients: [] },
          { name: 'Jus de pomme', ingredients: [] },
          { name: 'Soda', ingredients: ['glaçons', 'citron'] },
        ],
        starter: [
          { name: 'Salade composée', ingredients: ['tomate', 'œuf', 'thon', 'noix'] },
          { name: 'Soupe du jour', ingredients: ['crème', 'croûtons'] },
        ],
        mainCourse: [
          { name: 'Poulet rôti', ingredients: ['frites', 'sauce', 'salade'] },
          { name: 'Risotto aux légumes', ingredients: ['parmesan', 'champignons', 'beurre'] },
        ],
        dessert: [
          { name: 'Tarte aux pommes', ingredients: ['pâte feuilletée', 'crème fraîche'] },
          { name: 'Mousse au chocolat', ingredients: ['œuf', 'éclats de noisette'] },
        ],
      },
    },
  });

  await prisma.table.createMany({
    data: [
      { number: 1, maxNumberOfGuests: 2, restaurantId: restaurant.id },
      { number: 2, maxNumberOfGuests: 4, restaurantId: restaurant.id },
      { number: 3, maxNumberOfGuests: 4, restaurantId: restaurant.id },
      { number: 4, maxNumberOfGuests: 6, restaurantId: restaurant.id },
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