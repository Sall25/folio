// Signs a person into a room's JaaS meeting with their Folio account.
//
// Secrets (Edge Functions → Secrets):
//   JAAS_APP_ID       vpaas-magic-cookie-…
//   JAAS_KEY_ID       the API key's id, "vpaas-magic-cookie-…/abc123"
//   JAAS_PRIVATE_KEY  the whole private key file, BEGIN and END lines included
//
// Turn "Verify JWT" off for this function: it checks the caller itself.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const base64url = (data: Uint8Array | string) => {
  const bytes =
    typeof data === "string" ? new TextEncoder().encode(data) : data;
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
};

async function sign(claims: unknown, keyId: string, pem: string) {
  const der = Uint8Array.from(
    atob(pem.replace(/-----[^-]+-----/g, "").replace(/\\n|\s/g, "")),
    (c) => c.charCodeAt(0),
  );
  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const key = await crypto.subtle.importKey(
    "pkcs8",
    der,
    algorithm,
    false,
    ["sign"],
  );
  const head = base64url(
    JSON.stringify({ alg: "RS256", kid: keyId, typ: "JWT" }),
  );
  const unsigned = `${head}.${base64url(JSON.stringify(claims))}`;
  const signature = await crypto.subtle.sign(
    algorithm.name,
    key,
    new TextEncoder().encode(unsigned),
  );
  return `${unsigned}.${base64url(new Uint8Array(signature))}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const appId = Deno.env.get("JAAS_APP_ID");
  const keyId = Deno.env.get("JAAS_KEY_ID");
  const pem = Deno.env.get("JAAS_PRIVATE_KEY");
  if (!appId || !keyId || !pem) return reply(500, { error: "not configured" });

  // Everything below is read as the caller, so row security decides.
  const authorization = req.headers.get("Authorization") ?? "";
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authorization } } },
  );
  const { data: auth } = await supabase.auth.getUser(
    authorization.replace(/^Bearer /i, ""),
  );
  if (!auth.user) return reply(401, { error: "sign in first" });

  const { url } = await req.json().catch(() => ({ url: null }));
  const prefix = `https://8x8.vc/${appId}/`;
  if (typeof url !== "string" || !url.startsWith(prefix)) {
    return reply(400, { error: "not one of our meetings" });
  }

  // Visible only to people who can see the call's room.
  const { data: call } = await supabase
    .from("chat_calls")
    .select("started_by")
    .eq("url", url)
    .is("ended_at", null)
    .limit(1)
    .maybeSingle();
  if (!call) return reply(403, { error: "no open call you can join" });

  const { data: person } = await supabase
    .from("people")
    .select("name")
    .eq("id", auth.user.id)
    .limit(1)
    .maybeSingle();

  const now = Math.floor(Date.now() / 1000);
  const token = await sign(
    {
      aud: "jitsi",
      iss: "chat",
      sub: appId,
      room: url.slice(prefix.length),
      nbf: now - 10,
      exp: now + 3 * 60 * 60,
      context: {
        user: {
          id: auth.user.id,
          name: person?.name ?? "Folio user",
          email: auth.user.email ?? "",
          // Whoever started the call runs it.
          moderator: call.started_by === auth.user.id,
        },
        features: {
          recording: false,
          livestreaming: false,
          transcription: false,
          "outbound-call": false,
        },
      },
    },
    keyId,
    pem,
  );
  return reply(200, { token });
});