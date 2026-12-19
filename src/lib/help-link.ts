// The help center (src/features/help) lives at /help, for everyone: signed
// out it is also the page at "/", signed in it opens over the app (the auth
// gate shows it instead of the app while the address is /help). Inside it,
// pages are hash routes: #/help/<category>/<slug>.

export const HELP_PATH = "/help";

/** The address of the help center's home, or of one article
 *  ("category/slug"). */
export function helpUrl(article?: string): string {
  return article ? `${HELP_PATH}#/help/${article}` : `${HELP_PATH}#/`;
}

/** Opens the help center (on an article) in this window; Back returns. */
export function openHelp(article?: string): void {
  window.history.pushState(null, "", helpUrl(article));
  window.dispatchEvent(new PopStateEvent("popstate"));
}
