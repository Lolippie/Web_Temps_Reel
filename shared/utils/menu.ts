import type { MenuItem } from '../schemas/restaurant.schema';

/**
 * Format texte d'un plat dans l'éditeur du manager :
 * "Salade composée : tomate, œuf, thon" (ingrédients facultatifs).
 */
export function parseMenuLine(line: string): MenuItem | null {
  const [rawName, rawIngredients = ''] = line.split(':');
  const name = rawName.trim();
  if (!name) return null;

  const ingredients = [
    ...new Set(
      rawIngredients
        .split(',')
        .map((ingredient) => ingredient.trim())
        .filter(Boolean),
    ),
  ];
  return { name, ingredients };
}

export function formatMenuLine(item: MenuItem): string {
  return item.ingredients.length > 0 ? `${item.name} : ${item.ingredients.join(', ')}` : item.name;
}

/** Plusieurs lignes -> plats, sans doublon de nom. */
export function parseMenuLines(text: string): MenuItem[] {
  const items = new Map<string, MenuItem>();
  for (const line of text.split('\n')) {
    const item = parseMenuLine(line);
    if (item && !items.has(item.name)) items.set(item.name, item);
  }
  return [...items.values()];
}
