import { createHmac } from 'crypto';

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

export function makeToken(url, filename) {
  const payload = JSON.stringify({ u: url, f: filename || null });
  const encoded = b64urlEncode(payload);
  const sig = sign(encoded);
  return `${encoded}.${sig}`;
}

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
