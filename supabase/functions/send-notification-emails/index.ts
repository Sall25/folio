// send-notification-emails: emails the notifications that are still unread.
//
// Run every few minutes by a schedule (below). Each run claims what is due
// (unread for 10+ minutes, under a day old, not yet emailed, and the person
// hasn't turned email off — see claim_unemailed_notifications, migration
// 061), sends ONE email per person listing it, and hands back to the next
// run what the email provider refused.
//
// Not called by the browser, so it is deployed without JWT checking and
// guarded by its own secret instead:
//
//   supabase functions deploy send-notification-emails --no-verify-jwt
//   supabase functions deploy email-unsubscribe --no-verify-jwt
//   supabase secrets set \
//     RESEND_API_KEY=re_…  \
//     EMAIL_FROM="Folio <notifications@your-domain>"  \
//     NOTIFICATION_EMAIL_SECRET=<a long random string>  \
//     PUBLIC_APP_URL=https://your-folio-address  \
//     NOTIFICATION_EMAIL_LANG=fr          # fr or en (default fr)
//
// The schedule (SQL editor; needs the pg_cron and pg_net extensions):
//
//   select cron.schedule('send-notification-emails', '*/5 * * * *', $$
//     select net.http_post(
//       url := 'https://<project-ref>.supabase.co/functions/v1/send-notification-emails',
//       headers := jsonb_build_object(
//         'Authorization', 'Bearer <NOTIFICATION_EMAIL_SECRET>',
//         'Content-Type', 'application/json'),
//       body := '{}'::jsonb);
//   $$);
//
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to every function
// by Supabase; the service-role key stays in here, never in the browser.

import { createClient } from "npm:@supabase/supabase-js@2";
import { signPerson } from "../_shared/email-token.ts";
import {
  renderDigest,
  type DueNotification,
  type EmailLang,
} from "../_shared/notification-email.ts";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing secret: ${name}`);
  return value;
}

Deno.serve(async (req) => {
  let secret: string;
  try {
    secret = env("NOTIFICATION_EMAIL_SECRET");
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }

  // Only the schedule may run this.
  if (req.headers.get("Authorization") !== `Bearer ${secret}`) {
    return json({ error: "Unauthorized" }, 401);
  }

  try {
    const resendKey = env("RESEND_API_KEY");
    const from = env("EMAIL_FROM");
    const appUrl = env("PUBLIC_APP_URL").replace(/\/+$/, "");
    const supabaseUrl = env("SUPABASE_URL");
    const lang: EmailLang =
      Deno.env.get("NOTIFICATION_EMAIL_LANG") === "en" ? "en" : "fr";

    const db = createClient(supabaseUrl, env("SUPABASE_SERVICE_ROLE_KEY"), {
      auth: { persistSession: false },
    });

    const { data, error } = await db.rpc("claim_unemailed_notifications");
    if (error) throw new Error(error.message);

    const due = (data ?? []) as DueNotification[];
    const byPerson = new Map<string, DueNotification[]>();
    for (const n of due) {
      const list = byPerson.get(n.recipient_id) ?? [];
      list.push(n);
      byPerson.set(n.recipient_id, list);
    }

    let sent = 0;
    let failed = 0;

    for (const [personId, items] of byPerson) {
      const token = await signPerson(personId, secret);
      const unsubscribeUrl = `${supabaseUrl}/functions/v1/email-unsubscribe?u=${encodeURIComponent(personId)}&t=${token}`;
      const email = renderDigest({ items, appUrl, unsubscribeUrl, lang });

      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [items[0].recipient_email],
          subject: email.subject,
          html: email.html,
          text: email.text,
          headers: {
            "List-Unsubscribe": `<${unsubscribeUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        }),
      });

      if (response.ok) {
        sent += 1;
      } else {
        failed += 1;
        console.error(
          "Resend refused the email",
          response.status,
          await response.text(),
        );
        // Back to the queue: the next run tries again.
        await db.rpc("unclaim_notifications", {
          p_ids: items.map((n) => n.id),
        });
      }
    }

    return json({ people: byPerson.size, notifications: due.length, sent, failed });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});
