/**
 * Normalise un mot pour la comparaison : minuscules, sans accents.
 * "Évier" et "evier" sont donc considérés comme le même mot.
 */
export function normalizeWord(word: string): string {
  return word
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * Remplace par des astérisques chaque mot du texte figurant dans la liste
 * des mots bannis (comparaison insensible à la casse et aux accents).
 */
export function censorText(text: string, bannedWords: Iterable<string>): string {
  const banned = new Set(Array.from(bannedWords, normalizeWord));
  if (banned.size === 0) return text;

  return text.replace(/[\p{L}\p{N}'-]+/gu, (word) =>
    banned.has(normalizeWord(word)) ? '*'.repeat(word.length) : word,
  );
}
