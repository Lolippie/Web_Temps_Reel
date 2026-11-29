import type { RestaurantMenuOptions } from '@web-temps-reel/shared';
import { PrismaClient } from '../generated/prisma/client';

/** Menu d'une crêperie bretonne ; les ingrédients peuvent être retirés à la commande. */
const CREPERIE_MENU: RestaurantMenuOptions = {
  starter: [
    {
      name: 'Soupe de poissons',
      ingredients: ['rouille', 'croûtons', 'emmental râpé'],
    },
    {
      name: 'Salade bretonne',
      ingredients: [
        'salade verte',
        'andouille de Guémené',
        'pommes de terre',
        'oignons rouges',
        'vinaigrette au cidre',
      ],
    },
    {
      name: 'Huîtres de Cancale (6)',
      ingredients: [
        'citron',
        "vinaigre à l'échalote",
        'pain de seigle',
        'beurre demi-sel',
      ],
    },
    {
      name: 'Rillettes de sardines',
      ingredients: ['fromage frais', 'citron', 'ciboulette', 'pain grillé'],
    },
    {
      name: 'Assiette de charcuterie bretonne',
      ingredients: [
        'andouille',
        'pâté breton',
        'saucisson',
        'cornichons',
        'beurre demi-sel',
      ],
    },
    {
      name: 'Salade de chèvre chaud',
      ingredients: ['chèvre', 'miel', 'noix', 'salade verte', 'pain grillé'],
    },
    {
      name: 'Velouté de potimarron',
      ingredients: ['crème fraîche', 'noisettes torréfiées', 'ciboulette'],
    },
  ],
  mainCourse: [
    {
      name: 'Galette complète',
      ingredients: ['jambon', 'emmental', 'œuf'],
    },
    {
      name: 'Galette complète champignons',
      ingredients: [
        'jambon',
        'emmental',
        'œuf',
        'champignons',
        'crème fraîche',
      ],
    },
    {
      name: 'Galette bretonne',
      ingredients: [
        'andouille de Guémené',
        'pommes poêlées',
        'oignons confits',
        'emmental',
      ],
    },
    {
      name: 'Galette-saucisse',
      ingredients: ['saucisse de Bretagne', 'oignons', 'moutarde'],
    },
    {
      name: 'Galette savoyarde',
      ingredients: [
        'pommes de terre',
        'reblochon',
        'lardons',
        'oignons',
        'crème fraîche',
      ],
    },
    {
      name: 'Galette forestière',
      ingredients: [
        'champignons',
        'lardons',
        'emmental',
        'persillade',
        'crème fraîche',
      ],
    },
    {
      name: 'Galette paysanne',
      ingredients: [
        'saucisse',
        'pommes de terre',
        'oignons',
        'emmental',
        'œuf',
      ],
    },
    {
      name: 'Galette saumon',
      ingredients: ['saumon fumé', 'épinards', 'crème citronnée', 'aneth'],
    },
    {
      name: 'Galette Saint-Jacques',
      ingredients: [
        'noix de Saint-Jacques',
        'fondue de poireaux',
        'crème fraîche',
        'beurre',
      ],
    },
    {
      name: 'Galette chèvre miel',
      ingredients: ['chèvre', 'miel', 'noix', 'salade verte', 'tomates'],
    },
    {
      name: 'Galette végétarienne',
      ingredients: ['épinards', 'champignons', 'tomates', 'emmental', 'œuf'],
    },
    {
      name: 'Galette montagnarde',
      ingredients: ['raclette', 'jambon cru', 'pommes de terre', 'cornichons'],
    },
  ],
  dessert: [
    {
      name: 'Crêpe beurre sucre',
      ingredients: ['beurre demi-sel', 'sucre'],
    },
    {
      name: 'Crêpe caramel au beurre salé',
      ingredients: ['caramel au beurre salé', 'chantilly'],
    },
    {
      name: 'Crêpe chocolat',
      ingredients: ['chocolat maison', 'amandes effilées', 'chantilly'],
    },
    {
      name: 'Crêpe banane chocolat',
      ingredients: ['banane', 'chocolat maison', 'noix de coco râpée'],
    },
    {
      name: 'Crêpe pomme caramel',
      ingredients: [
        'pommes poêlées',
        'caramel au beurre salé',
        'glace vanille',
      ],
    },
    {
      name: 'Crêpe Belle-Hélène',
      ingredients: [
        'poire',
        'chocolat chaud',
        'glace vanille',
        'amandes effilées',
        'chantilly',
      ],
    },
    {
      name: 'Crêpe Suzette flambée',
      ingredients: ['beurre', 'sucre', 'orange', 'Grand Marnier'],
    },
    {
      name: 'Crêpe miel citron',
      ingredients: ['miel', 'citron'],
    },
    {
      name: 'Crêpe crème de marrons',
      ingredients: ['crème de marrons', 'chantilly'],
    },
    {
      name: 'Far breton aux pruneaux',
      ingredients: ['pruneaux', 'crème fraîche'],
    },
    {
      name: 'Kouign-amann tiède',
      ingredients: ['glace vanille', 'caramel au beurre salé'],
    },
  ],
  drink: [
    {
      name: 'Bolée de cidre brut',
      ingredients: [],
    },
    {
      name: 'Bolée de cidre doux',
      ingredients: [],
    },
    {
      name: 'Poiré',
      ingredients: [],
    },
    {
      name: 'Kir breton',
      ingredients: ['crème de cassis'],
    },
    {
      name: 'Chouchen',
      ingredients: ['glaçons'],
    },
    {
      name: 'Bière blonde bretonne',
      ingredients: [],
    },
    {
      name: 'Lait ribot',
      ingredients: [],
    },
    {
      name: 'Jus de pomme artisanal',
      ingredients: ['glaçons'],
    },
    {
      name: 'Limonade artisanale',
      ingredients: ['glaçons', 'citron'],
    },
    {
      name: 'Cola breton',
      ingredients: ['glaçons', 'citron'],
    },
    {
      name: 'Eau minérale plate',
      ingredients: [],
    },
    {
      name: 'Eau minérale pétillante',
      ingredients: ['citron'],
    },
    {
      name: 'Café',
      ingredients: ['sucre'],
    },
    {
      name: 'Thé',
      ingredients: ['sucre', 'citron'],
    },
    {
      name: 'Chocolat chaud',
      ingredients: ['chantilly'],
    },
  ],
};

const prisma = new PrismaClient();

async function main() {
  const existingRestaurant = await prisma.restaurant.findFirst();

  if (existingRestaurant) {
    console.log('Seed déjà exécutée.');
    return;
  }

  const restaurant = await prisma.restaurant.create({
    data: {
      menuOptions: CREPERIE_MENU,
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

  console.log('Données initiales créées !');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
