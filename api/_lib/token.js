import { createHmac } from 'crypto';

// Secret used to sign proxied-download tokens. Set DL_SECRET in your Vercel
// project env vars for production; falls back to a dev-only default so
// local `vite`/`vercel dev` keeps working out of the box.
const SECRET = process.env.DL_SECRET || 'shpayxz-dev-secret-change-me';

function b64urlEncode(str) {
  return Buffer.from(str, 'utf8').toString('base64url');
}

function b64urlDecode(str) {
  return Buffer.from(str, 'base64url').toString('utf8');
}

function sign(payload) {
  return createHmac('sha256', SECRET).update(payload).digest('base64url').slice(0, 22);
}

// Encodes a real file URL (plus an optional filename hint) into an opaque,
// signed token. This token is what we hand back to the frontend instead of
// the upstream file URL, so links shown/clicked by the user stay on our own
// domain (e.g. alt.shzpay.biz.id/dl/<token> or shpayxz.vercel.app/dl/<token>)
// rather than pointing at the upstream API's file host.
export function makeToken(url, filename) {
  const payload = JSON.stringify({ u: url, f: filename || null });
  const encoded = b64urlEncode(payload);
  const sig = sign(encoded);
  return `${encoded}.${sig}`;
}

// Verifies + decodes a token produced by makeToken. Returns null if the
// token is malformed or the signature doesn't match (tamper/forgery guard —
// without this, /dl/:token would be an open redirect to anywhere).
export function readToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const idx = token.lastIndexOf('.');
  const encoded = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  if (sign(encoded) !== sig) return null;
  try {
    const payload = JSON.parse(b64urlDecode(encoded));
    if (!payload.u || typeof payload.u !== 'string') return null;
    return { url: payload.u, filename: payload.f || null };
  } catch {
    return null;
  }
}
