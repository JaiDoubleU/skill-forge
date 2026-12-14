import { NextResponse } from "next/server";
import { Octokit } from "@octokit/rest";
import { HttpError, requireSession } from "./session";

export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
      const status = typeof (e as { status?: unknown })?.status === "number" ? (e as { status: number }).status : 500;
      const message = e instanceof Error ? e.message : "Server error";
      return NextResponse.json({ error: message }, { status: status >= 400 && status < 600 ? status : 500 });
    }
  };
}

export async function octo(): Promise<Octokit> {
  const s = await requireSession();
  return new Octokit({ auth: s.token });
}

export function splitRepo(repo: string | null): { owner: string; repo: string } {
  const m = (repo ?? "").match(/^([\w.-]+)\/([\w.-]+)$/);
  if (!m) throw new HttpError(400, "repo must look like owner/name");
  return { owner: m[1], repo: m[2] };
}

export function need(v: string | null, label: string): string {
  if (!v) throw new HttpError(400, `${label} required`);
  return v;
}

// Only allow safe relative skill names / paths.
export function safeSegment(s: string, label: string): string {
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(s) || s.includes("..")) throw new HttpError(400, `bad ${label}`);
  return s;
}
export function safeRelPath(p: string): string {
  if (!p || p.startsWith("/") || p.includes("..") || p.includes("\\") || p.length > 200) {
    throw new HttpError(400, `bad path: ${p}`);
  }
  return p;
}

export const json = (data: unknown, init?: ResponseInit) => NextResponse.json(data, init);
