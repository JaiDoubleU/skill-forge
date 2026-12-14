import { handle, json, need, octo, splitRepo } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request) => {
  const { owner, repo } = splitRepo(new URL(req.url).searchParams.get("repo"));
  const o = await octo();
  const { data } = await o.repos.listBranches({ owner, repo, per_page: 100 });
  return json({ branches: data.map((b) => b.name) });
});

// Create a branch: { repo, name, from }
export const POST = handle(async (req: Request) => {
  const b = (await req.json()) as { repo?: string; name?: string; from?: string };
  const { owner, repo } = splitRepo(b.repo ?? null);
  const name = need(b.name ?? null, "name");
  const from = need(b.from ?? null, "from");
  if (!/^[\w./-]{1,100}$/.test(name) || name.includes("..")) return json({ error: "bad branch name" }, { status: 400 });
  const o = await octo();
  const base = await o.git.getRef({ owner, repo, ref: `heads/${from}` });
  await o.git.createRef({ owner, repo, ref: `refs/heads/${name}`, sha: base.data.object.sha });
  return json({ ok: true });
});
