// The unsubscribe link in a notification email: the person's id and a
// signature of it, made with a secret only the functions know. Whoever holds
// the link can turn that one person's emails off, and nothing else.

const encoder = new TextEncoder();

async function key(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

function toHex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function signPerson(
  personId: string,
  secret: string,
): Promise<string> {
  const signature = await crypto.subtle.sign(
    "HMAC",
    await key(secret),
    encoder.encode(`unsubscribe:${personId}`),
  );
  return toHex(signature);
}

export async function verifyPerson(
  personId: string,
  token: string,
  secret: string,
): Promise<boolean> {
  const expected = await signPerson(personId, secret);
  if (expected.length !== token.length) return false;
  // Same time for every mismatch.
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ token.charCodeAt(i);
  }
  return diff === 0;
}
