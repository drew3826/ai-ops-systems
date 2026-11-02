// Cloudflare Access check. Every page and read API needs a valid Access login token, so the
// dashboard stays closed (403) until Access is set up in front of dash.example.test.
// ACCESS_TEAM_DOMAIN = "<team>.cloudflareaccess.com", ACCESS_AUD = the Access application's AUD tag.

let certs: { keys: (JsonWebKey & { kid: string })[]; at: number } | null = null;

const b64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const json = (s: string) => JSON.parse(new TextDecoder().decode(b64url(s)));

export async function accessEmail(req: Request, team: string | undefined, aud: string | undefined): Promise<string | null> {
  const jwt = req.headers.get('Cf-Access-Jwt-Assertion');
  if (!jwt || !team || !aud) return null;
  const [h, p, sig] = jwt.split('.');
  if (!h || !p || !sig) return null;
  const header = json(h), payload = json(p);
  if (!(Array.isArray(payload.aud) ? payload.aud : [payload.aud]).includes(aud)) return null;
  if (payload.iss !== `https://${team}`) return null;
  if (!payload.exp || payload.exp * 1000 < Date.now()) return null;
  if (!certs || Date.now() - certs.at > 3_600_000) {
    const r = await fetch(`https://${team}/cdn-cgi/access/certs`);
    if (!r.ok) return null;
    certs = { keys: ((await r.json()) as any).keys, at: Date.now() };
  }
  const jwk = certs.keys.find(k => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(sig), new TextEncoder().encode(`${h}.${p}`));
  return ok ? (payload.email ?? 'service') : null;
}
