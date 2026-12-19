export function normalizeTitle(input: string) {
  return input
    .toLowerCase()
    .replace(/[\s\-_·.,，。!！?？"'“”‘’()（）\[\]【】]/g, '')
    .trim();
}