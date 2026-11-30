// The page a live code block runs: its HTML, CSS and JS in one document, for
// a sandboxed frame (allow-scripts only: no access to Folio, its cookies or
// storage). The frame reports console output and errors to the block by
// postMessage, tagged with the block's channel.
//
// The HTML tab can hold a fragment (<button>…) or a whole page
// (<!DOCTYPE html><html><head>…). In a whole page, the CSS goes where it
// links style.css (or at the end of <head>), the JS where it loads
// script.js (or at the end of <body>): there are no files to fetch, so
// those links are filled in instead.

const escapeClosing = (code: string, tag: string) =>
  code.replace(new RegExp(`</${tag}`, "gi"), `<\\/${tag}`);

/** <link … href="style.css" …> (any attribute order, quotes optional). */
const STYLE_LINK = /<link\b[^>]*\bhref\s*=\s*["']?\.?\/?style\.css["']?[^>]*>/gi;
/** <script … src="script.js" …></script>. */
const SCRIPT_TAG =
  /<script\b[^>]*\bsrc\s*=\s*["']?\.?\/?script\.js["']?[^>]*>\s*<\/script>/gi;

function bridgeScript(channel: string): string {
  return `<script>
(function () {
  var channel = ${JSON.stringify(channel)};
  function send(level, args) {
    try {
      parent.postMessage({ source: "folio-live-code", channel: channel, level: level,
        text: Array.prototype.map.call(args, function (a) {
          if (a instanceof Error) return a.message;
          if (typeof a === "object") { try { return JSON.stringify(a); } catch (e) { return String(a); } }
          return String(a);
        }).join(" ") }, "*");
    } catch (e) {}
  }
  ["log", "info", "warn", "error"].forEach(function (level) {
    var original = console[level];
    console[level] = function () { send(level, arguments); original.apply(console, arguments); };
  });
  window.addEventListener("error", function (e) { send("error", [e.message + (e.lineno ? " (line " + e.lineno + ")" : "")]); });
  window.addEventListener("unhandledrejection", function (e) { send("error", [String(e.reason)]); });
})();
</script>`;
}

/** Inserts `what` at the first rule that matches: right after (`after`) or
 *  right before (`before`) a tag; else at the start or the end. */
function insertAt(
  doc: string,
  what: string,
  rules: ({ after: RegExp } | { before: RegExp })[],
  fallback: "start" | "end",
): string {
  for (const rule of rules) {
    const re = "after" in rule ? rule.after : rule.before;
    const m = re.exec(doc);
    if (!m) continue;
    const at = "after" in rule ? m.index + m[0].length : m.index;
    return doc.slice(0, at) + what + doc.slice(at);
  }
  return fallback === "start" ? what + doc : doc + what;
}

const isWholePage = (html: string) => /<!doctype|<html[\s>]|<head[\s>]|<body[\s>]/i.test(html);

export function liveCodeDocument(
  html: string,
  css: string,
  js: string,
  channel: string,
): string {
  const style = `<style>${escapeClosing(css, "style")}</style>`;
  const script = js.trim() ? `<script>${escapeClosing(js, "script")}</script>` : "";
  const base = `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`;

  if (!isWholePage(html)) {
    // A fragment: drop links to the files (they're filled in below).
    const body = html.replace(STYLE_LINK, "").replace(SCRIPT_TAG, "");
    return `<!doctype html>
<html>
<head>
${base}
${bridgeScript(channel)}
<style>body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;margin:16px;}</style>
${style}
</head>
<body>
${body}
${script}
</body>
</html>`;
  }

  // A whole page: fill in its links, or add the code where it would go.
  let doc = html;
  let styled = false;
  doc = doc.replace(STYLE_LINK, () => {
    if (styled) return "";
    styled = true;
    return style;
  });
  let scripted = false;
  doc = doc.replace(SCRIPT_TAG, () => {
    if (scripted) return "";
    scripted = true;
    return script;
  });
  if (!styled)
    doc = insertAt(doc, style, [{ before: /<\/head>/i }, { after: /<body[^>]*>/i }], "start");
  if (!scripted && script)
    doc = insertAt(doc, script, [{ before: /<\/body>/i }], "end");
  // The console bridge first, so it sees everything the page logs.
  doc = insertAt(
    doc,
    bridgeScript(channel),
    [{ after: /<head(\s[^>]*)?>/i }, { before: /<body[^>]*>/i }, { after: /<html[^>]*>/i }],
    "start",
  );
  return doc;
}

// ── A project of files ──────────────────────────────────────────────────────
//
// The same idea as above, for more than three files: the page being run is
// read, and every reference in it that names a file in the project is
// replaced by what that file holds. Stylesheets and scripts are put in
// where they were linked, so the order the author wrote stays the order
// the browser sees; pictures and anything else with a URL of its own are
// pointed at it.
//
// No bundler and no server. The frame gets one document, which is what
// keeps it sandboxed with nothing but allow-scripts: there is nothing for
// it to fetch, so there is nothing it could fetch from Folio.

/** What a file holds, or where it is, for the ones that are not text. */
export interface ProjectFile {
  text?: string;
  /** For a picture: where the frame can load it from. */
  url?: string;
}

export type ProjectFiles = Map<string, ProjectFile>;

/** <link … href="…"> and <script … src="…"></script>, any attribute order. */
const LINK_TAG = /<link\b[^>]*>/gi;
const SRC_SCRIPT = /<script\b[^>]*\bsrc\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)[^>]*>\s*<\/script>/gi;
const SRC_ATTR = /\b(src|poster)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi;
const HREF = /\bhref\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i;
const CSS_URL = /url\(\s*("[^"]*"|'[^']*'|[^)]*)\s*\)/gi;

const unquote = (v: string) => v.replace(/^["']|["']$/g, "").trim();

/** A stylesheet's own references, followed from where it lives. */
function cssWithFiles(
  path: string,
  text: string,
  files: ProjectFiles,
  resolve: (from: string, ref: string) => string | null,
): string {
  return text.replace(CSS_URL, (all, raw: string) => {
    const at = resolve(path, unquote(raw));
    const found = at ? files.get(at) : null;
    if (!found) return all;
    if (found.url) return `url("${found.url}")`;
    return all;
  });
}

/**
 * The page a project runs. `entry` is the file being looked at — a project
 * can hold several pages, and the one on show is the one that runs.
 */
export function liveCodeProjectDocument(
  files: ProjectFiles,
  entry: string,
  channel: string,
  resolve: (from: string, ref: string) => string | null,
): string {
  const page = files.get(entry);
  if (!page?.text) return liveCodeDocument("", "", "", channel);

  let html = page.text;

  // Stylesheets, where they were linked.
  html = html.replace(LINK_TAG, (tag) => {
    if (!/\brel\s*=\s*["']?stylesheet/i.test(tag)) return tag;
    const href = HREF.exec(tag);
    if (!href) return tag;
    const at = resolve(entry, unquote(href[1]));
    const found = at ? files.get(at) : null;
    if (!found?.text) return tag;
    return `<style data-from="${at}">${escapeClosing(
      cssWithFiles(at as string, found.text, files, resolve),
      "style",
    )}</style>`;
  });

  // Scripts, where they were loaded.
  html = html.replace(SRC_SCRIPT, (tag, raw: string) => {
    const at = resolve(entry, unquote(raw));
    const found = at ? files.get(at) : null;
    if (!found?.text) return tag;
    const type = /\btype\s*=\s*["']?module/i.test(tag) ? ' type="module"' : "";
    return `<script${type} data-from="${at}">${escapeClosing(
      found.text,
      "script",
    )}</script>`;
  });

  // Pictures, video posters and the like: pointed at the file itself.
  html = html.replace(SRC_ATTR, (all, name: string, raw: string) => {
    const at = resolve(entry, unquote(raw));
    const found = at ? files.get(at) : null;
    return found?.url ? `${name}="${found.url}"` : all;
  });

  // A page that is only a fragment still needs a document around it.
  if (!isWholePage(html))
    return liveCodeDocument(html, "", "", channel);

  return insertAt(
    html,
    bridgeScript(channel),
    [
      { after: /<head(\s[^>]*)?>/i },
      { before: /<body[^>]*>/i },
      { after: /<html[^>]*>/i },
    ],
    "start",
  );
}
