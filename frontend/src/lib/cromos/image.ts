/** ¿La carta tiene una foto de verdad? AniList usa "default.jpg" cuando no hay. */
export function hasRealImage(url: string | null | undefined): url is string {
  if (!url) return false;
  if (url.startsWith('/cards/')) return true;
  return url.startsWith('https://') && !/\/default\.(?:jpe?g|png|gif|webp)(?:\?.*)?$/i.test(url);
}
