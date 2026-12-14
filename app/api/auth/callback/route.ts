import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { setSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const jar = await cookies();
  const expected = jar.get("sf_state")?.value;
  jar.delete("sf_state");
  const home = (q: string) => NextResponse.redirect(new URL(`/?${q}`, req.url));

  if (!code || !state || !expected || state !== expected) return home("auth_error=state");

  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.GITHUB_CLIENT_ID,
      client_secret: process.env.GITHUB_CLIENT_SECRET,
      code,
    }),
  });
  const tok = (await tokenRes.json()) as { access_token?: string };
  if (!tok.access_token) return home("auth_error=token");

  const meRes = await fetch("https://api.github.com/user", {
    headers: { Authorization: `Bearer ${tok.access_token}`, Accept: "application/vnd.github+json" },
  });
  if (!meRes.ok) return home("auth_error=user");
  const me = (await meRes.json()) as { login: string };

  const allow = (process.env.ALLOWED_GITHUB_USERS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (allow.length && !allow.includes(me.login.toLowerCase())) return home("auth_error=not_allowed");

  await setSession({ token: tok.access_token, login: me.login });
  return home("signed_in=1");
}
