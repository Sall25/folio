// Addresses the public pages link to.

export const GITHUB_URL = "https://github.com/Sall25/folio";
export const RELEASES_URL = `${GITHUB_URL}/releases/latest`;
/** The Discord invite: VITE_DISCORD_URL when it's set, else the one in the
 *  README. */
export const DISCORD_URL = import.meta.env.VITE_DISCORD_URL as
  | string
  | undefined;
