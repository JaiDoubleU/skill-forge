import { NextResponse } from "next/server";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const id = process.env.GITHUB_CLIENT_ID;
  if (!id) return NextResponse.json({ error: "GITHUB_CLIENT_ID not set" }, { status: 500 });
  const state = crypto.randomUUID();
  (await cookies()).set("sf_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  const u = new URL("https://github.com/login/oauth/authorize");
  u.searchParams.set("client_id", id);
  u.searchParams.set("scope", "repo");
  u.searchParams.set("state", state);
  u.searchParams.set("redirect_uri", new URL("/api/auth/callback", req.url).toString());
  return NextResponse.redirect(u);
}
