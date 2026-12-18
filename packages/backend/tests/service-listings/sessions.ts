export const SESSION_SECRET = "service-listings-test-session-secret-long-enough";

export const wallet = (prefix: "G" | "C", letter: string) => prefix + letter.repeat(55);

function encode(value: Uint8Array): string {
  return btoa(String.fromCharCode(...value))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function signSession(
  address: string,
  expiresAt = Date.now() + 15 * 60_000,
  key = SESSION_SECRET,
): Promise<string> {
  const payload = encode(
    new TextEncoder().encode(
      JSON.stringify({ sub: address, exp: expiresAt, aud: "highrable-social" }),
    ),
  );
  const hmac = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", hmac, new TextEncoder().encode(payload)),
  );
  return `${payload}.${encode(signature)}`;
}
