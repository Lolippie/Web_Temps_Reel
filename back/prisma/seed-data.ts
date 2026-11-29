import type {
  MenuCategory,
  RestaurantMenuOptions,
  StaffRole,
} from '@web-temps-reel/shared';

/**
 * Données de départ du restaurant : la configuration mise en place dans
 * l'application (menu, équipe, salle, modération du chat).
 */

/** Menu de la crêperie ; les ingrédients peuvent être retirés à la commande. */
export const SEED_MENU: RestaurantMenuOptions = {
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

/** Équipe : serveurs, et cuisiniers avec leurs types de plats. */
export const SEED_STAFF: Array<{
  firstName: string;
  lastName: string;
  role: StaffRole;
  categories: MenuCategory[];
}> = [
  {
    firstName: 'Inès',
    lastName: 'Bertrand',
    role: 'waiter',
    categories: [],
  },
  {
    firstName: 'Julien',
    lastName: 'Chevalier',
    role: 'cook',
    categories: ['dessert', 'starter'],
  },
  {
    firstName: 'Manon',
    lastName: 'Garnier',
    role: 'cook',
    categories: ['drink', 'starter'],
  },
  {
    firstName: 'Thomas',
    lastName: 'Girard',
    role: 'cook',
    categories: ['drink'],
  },
  {
    firstName: 'Camille',
    lastName: 'Laurent',
    role: 'waiter',
    categories: [],
  },
  {
    firstName: 'Hugo',
    lastName: 'Lefèvre',
    role: 'waiter',
    categories: [],
  },
  {
    firstName: 'Léa',
    lastName: 'Moreau',
    role: 'cook',
    categories: ['mainCourse'],
  },
  {
    firstName: 'Nathan',
    lastName: 'Rousseau',
    role: 'cook',
    categories: ['mainCourse'],
  },
  {
    firstName: 'Chloé',
    lastName: 'Ting',
    role: 'waiter',
    categories: [],
  },
];

/** Salle : tables et serveur responsable (« Prénom Nom », zone fixe). */
export const SEED_TABLES: Array<{
  number: number;
  maxNumberOfGuests: number;
  waiter: string | null;
}> = [
  {
    number: 1,
    maxNumberOfGuests: 2,
    waiter: 'Hugo Lefèvre',
  },
  {
    number: 2,
    maxNumberOfGuests: 4,
    waiter: 'Chloé Ting',
  },
  {
    number: 3,
    maxNumberOfGuests: 4,
    waiter: 'Hugo Lefèvre',
  },
  {
    number: 4,
    maxNumberOfGuests: 6,
    waiter: 'Chloé Ting',
  },
  {
    number: 5,
    maxNumberOfGuests: 4,
    waiter: 'Camille Laurent',
  },
  {
    number: 6,
    maxNumberOfGuests: 2,
    waiter: 'Camille Laurent',
  },
  {
    number: 7,
    maxNumberOfGuests: 2,
    waiter: 'Inès Bertrand',
  },
  {
    number: 8,
    maxNumberOfGuests: 6,
    waiter: 'Inès Bertrand',
  },
];

/** Mots bannis du chat (normalisés : minuscules, sans accents). */
export const SEED_BANNED_WORDS: string[] = [
  'connard',
  'connarde',
  'emmerde',
  'gueule',
  'merde',
  'pute',
  'salop',
  'salope',
];
