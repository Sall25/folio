// Addresses the public pages link to.

export const GITHUB_URL = "https://github.com/Sall25/folio";
export const RELEASES_URL = `${GITHUB_URL}/releases/latest`;
/** The Discord invite (VITE_DISCORD_URL). Kept out of the code so it isn't
 *  public; without it the Discord links are left out. */
export const DISCORD_URL =
  (import.meta.env.VITE_DISCORD_URL as string | undefined) || null;
