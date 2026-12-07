// What a notification email says. Plain functions, no network: the function
// that sends (send-notification-emails) and anything that wants to look at
// the result share them.

export type EmailLang = "en" | "fr";

export interface DueNotification {
  id: string;
  recipient_id: string;
  recipient_email: string;
  recipient_name: string | null;
  actor_name: string | null;
  type: string;
  title: string;
  message: string;
  source_page_id: string | null;
  source_page_title: string | null;
  source_room_id: string | null;
  teamspace_id: string | null;
  created_at: number;
}

const WORDS = {
  en: {
    hello: (name: string) => `Hi ${name},`,
    intro: (n: number) =>
      n === 1
        ? "You have something you haven't read on Folio:"
        : `You have ${n} things you haven't read on Folio:`,
    open: "Open Folio",
    openOne: "Open",
    inPage: (title: string) => `in ${title}`,
    footer:
      "You get this because these notifications were still unread in Folio.",
    unsubscribe: "Stop these emails",
    subjectOne: (title: string) => title,
    subjectMany: (n: number) => `${n} unread notifications on Folio`,
  },
  fr: {
    hello: (name: string) => `Bonjour ${name},`,
    intro: (n: number) =>
      n === 1
        ? "Tu as une notification non lue sur Folio :"
        : `Tu as ${n} notifications non lues sur Folio :`,
    open: "Ouvrir Folio",
    openOne: "Ouvrir",
    inPage: (title: string) => `dans ${title}`,
    footer:
      "Tu reçois ce message car ces notifications n'avaient pas été lues dans Folio.",
    unsubscribe: "Ne plus recevoir ces e-mails",
    subjectOne: (title: string) => title,
    subjectMany: (n: number) => `${n} notifications non lues sur Folio`,
  },
} as const;

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Where a notification leads in the web app. */
export function notificationPath(n: DueNotification): string {
  const ts = n.teamspace_id ? `/t/${encodeURIComponent(n.teamspace_id)}` : "";
  if (n.source_room_id && !n.source_page_id) {
    return `${ts}/chat/${encodeURIComponent(n.source_room_id)}`;
  }
  if (n.source_page_id) {
    return `${ts}/page/${encodeURIComponent(n.source_page_id)}`;
  }
  return "/inbox";
}

function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export function renderDigest(options: {
  items: DueNotification[];
  appUrl: string;
  unsubscribeUrl: string;
  lang: EmailLang;
}): RenderedEmail {
  const { items, appUrl, unsubscribeUrl, lang } = options;
  const w = WORDS[lang];
  const first = items[0];
  const name = first.recipient_name?.split(" ")[0] || "";

  const subject =
    items.length === 1
      ? w.subjectOne(clip(first.title, 120))
      : w.subjectMany(items.length);

  const rows = items.map((n) => {
    const link = `${appUrl}${notificationPath(n)}`;
    const where = n.source_page_title ? w.inPage(n.source_page_title) : "";
    return { n, link, where };
  });

  const html = `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f6f5f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#2b2a28">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px">
  <p style="margin:0 0 6px;font-size:15px">${escapeHtml(name ? w.hello(name) : "")}</p>
  <p style="margin:0 0 20px;font-size:15px;color:#6b6a67">${escapeHtml(w.intro(items.length))}</p>
  ${rows
    .map(
      ({ n, link, where }) => `<div style="border-top:1px solid #ecebe8;padding:14px 0">
    <div style="font-size:15px;font-weight:600">${escapeHtml(clip(n.title, 160))}</div>
    ${n.message ? `<div style="margin-top:4px;font-size:14px;color:#55544f">${escapeHtml(clip(n.message, 240))}</div>` : ""}
    ${where ? `<div style="margin-top:4px;font-size:12px;color:#8f8d88">${escapeHtml(where)}</div>` : ""}
    <a href="${escapeHtml(link)}" style="display:inline-block;margin-top:8px;font-size:13px;color:#e2566a;text-decoration:none">${escapeHtml(w.openOne)} →</a>
  </div>`,
    )
    .join("\n  ")}
  <div style="margin-top:20px">
    <a href="${escapeHtml(appUrl)}/inbox" style="display:inline-block;background:#e2566a;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 18px;border-radius:8px">${escapeHtml(w.open)}</a>
  </div>
  <p style="margin:24px 0 0;font-size:12px;color:#8f8d88">${escapeHtml(w.footer)}
    <a href="${escapeHtml(unsubscribeUrl)}" style="color:#8f8d88">${escapeHtml(w.unsubscribe)}</a></p>
</div>
</body></html>`;

  const text = [
    name ? w.hello(name) : "",
    "",
    w.intro(items.length),
    "",
    ...rows.map(
      ({ n, link, where }) =>
        `- ${clip(n.title, 160)}${n.message ? `\n  ${clip(n.message, 240)}` : ""}${where ? `\n  ${where}` : ""}\n  ${link}`,
    ),
    "",
    `${w.open}: ${appUrl}/inbox`,
    "",
    `${w.footer}`,
    `${w.unsubscribe}: ${unsubscribeUrl}`,
  ].join("\n");

  return { subject, html, text };
}
