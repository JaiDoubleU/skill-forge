import { EncryptJWT, jwtDecrypt } from "jose";
import { cookies } from "next/headers";

const COOKIE = "sf_session";

async function key(): Promise<Uint8Array> {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new HttpError(500, "AUTH_SECRET missing or under 32 chars");
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return new Uint8Array(buf);
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export type Session = { token: string; login: string };

export async function setSession(s: Session) {
  const jwt = await new EncryptJWT({ ...s })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setExpirationTime("7d")
    .encrypt(await key());
  (await cookies()).set(COOKIE, jwt, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function getSession(): Promise<Session | null> {
  const c = (await cookies()).get(COOKIE)?.value;
  if (!c) return null;
  try {
    const { payload } = await jwtDecrypt(c, await key());
    if (typeof payload.token === "string" && typeof payload.login === "string") {
      return { token: payload.token, login: payload.login };
    }
  } catch {
    /* expired or tampered */
  }
  return null;
}

export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) throw new HttpError(401, "Not signed in");
  return s;
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}
