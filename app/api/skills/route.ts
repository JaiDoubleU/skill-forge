import { handle, json, octo, safeSegment, splitRepo, need } from "@/lib/api";

export const dynamic = "force-dynamic";

// List skill folders (dirs containing SKILL.md) under <dir>/ on a branch.
export const GET = handle(async (req: Request) => {
  const q = new URL(req.url).searchParams;
  const { owner, repo } = splitRepo(q.get("repo"));
  const branch = need(q.get("branch"), "branch");
  const dir = safeSegment(q.get("dir") || "skills", "dir");
  const o = await octo();
  const tree = await o.git.getTree({ owner, repo, tree_sha: branch, recursive: "true" });
  const names = new Set<string>();
  for (const t of tree.data.tree) {
    const m = t.path?.match(new RegExp(`^${dir}/([^/]+)/SKILL\\.md$`));
    if (t.type === "blob" && m) names.add(m[1]);
  }
  return json({ skills: [...names].sort(), truncated: tree.data.truncated ?? false });
});
