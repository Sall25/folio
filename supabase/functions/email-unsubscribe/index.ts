// email-unsubscribe: the link at the bottom of a notification email.
//
// GET  ?u=<person id>&t=<signature>  → turns that person's notification
//                                       emails off and says so on a small page
// POST (same address) is the one-click form mail apps use for the
// List-Unsubscribe header.
//
// Deployed without JWT checking (the link is opened from a mail app):
//   supabase functions deploy email-unsubscribe --no-verify-jwt
// The signature (see _shared/email-token.ts) is what proves the link is ours.

import { createClient } from "npm:@supabase/supabase-js@2";
import { verifyPerson } from "../_shared/email-token.ts";
import { escapeHtml } from "../_shared/notification-email.ts";

function page(title: string, body: string, status = 200): Response {
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:48px 20px;background:#f6f5f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#2b2a28">
<div style="max-width:440px;margin:0 auto;background:#fff;border-radius:12px;padding:28px">
<h1 style="margin:0 0 10px;font-size:18px">${escapeHtml(title)}</h1>
<p style="margin:0;font-size:15px;color:#55544f;line-height:1.5">${body}</p></div></body></html>`;
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

// Same language as the emails (NOTIFICATION_EMAIL_LANG, French by default).
const EN = Deno.env.get("NOTIFICATION_EMAIL_LANG") === "en";
const TEXT: Record<"invalid" | "failed" | "done", [string, string]> = EN
  ? {
      invalid: ["Invalid link", "This link is not valid."],
      failed: ["Something went wrong", "Please try again later."],
      done: [
        "You won't get these emails anymore",
        "Folio will no longer email you about notifications you haven't read. You can turn it back on any time in Settings → My notifications.",
      ],
    }
  : {
      invalid: ["Lien invalide", "Ce lien n'est pas valide."],
      failed: ["Un problème est survenu", "Réessaie un peu plus tard."],
      done: [
        "Tu ne recevras plus ces e-mails",
        "Folio ne t'enverra plus d'e-mail pour les notifications non lues. Tu peux le réactiver à tout moment dans Paramètres → Mes notifications.",
      ],
    };

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const personId = url.searchParams.get("u") ?? "";
  const token = url.searchParams.get("t") ?? "";
  const secret = Deno.env.get("NOTIFICATION_EMAIL_SECRET");

  if (!secret || !personId || !token) {
    return page(...TEXT.invalid, 400);
  }
  if (!(await verifyPerson(personId, token, secret))) {
    return page(...TEXT.invalid, 400);
  }

  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const { data: person, error } = await db
    .from("people")
    .select("notification_settings")
    .eq("id", personId)
    .maybeSingle();
  if (error || !person) {
    return page(...TEXT.failed, 500);
  }

  const next = { ...(person.notification_settings ?? {}), email: false };
  const { error: updateError } = await db
    .from("people")
    .update({ notification_settings: next })
    .eq("id", personId);
  if (updateError) {
    return page(...TEXT.failed, 500);
  }

  // A mail app's one-click POST only needs the status.
  if (req.method === "POST") return new Response(null, { status: 200 });

  return page(...TEXT.done);
});
