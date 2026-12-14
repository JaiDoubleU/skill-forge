import { handle, json, need, octo, safeRelPath, splitRepo } from "@/lib/api";
import type { FileChange } from "@/lib/types";

export const dynamic = "force-dynamic";

// Push: one atomic multi-file commit. Refuses if a file changed on GitHub since it was pulled.
export const POST = handle(async (req: Request) => {
  const b = (await req.json()) as { repo?: string; branch?: string; message?: string; changes?: FileChange[] };
  const { owner, repo } = splitRepo(b.repo ?? null);
  const branch = need(b.branch ?? null, "branch");
  const message = need(b.message?.trim() || null, "message");
  const changes = b.changes ?? [];
  if (!changes.length) return json({ error: "no changes" }, { status: 400 });
  if (changes.length > 100) return json({ error: "too many files in one commit" }, { status: 400 });
  changes.forEach((c) => safeRelPath(c.path));

  const o = await octo();
  const ref = await o.git.getRef({ owner, repo, ref: `heads/${branch}` });
  const headSha = ref.data.object.sha;
  const head = await o.git.getCommit({ owner, repo, commit_sha: headSha });
  const tree = await o.git.getTree({ owner, repo, tree_sha: head.data.tree.sha, recursive: "true" });
  const current = new Map(tree.data.tree.filter((t) => t.type === "blob").map((t) => [t.path!, t.sha!]));

  const conflicts = changes.filter((c) => (current.get(c.path) ?? null) !== (c.baseSha ?? null)).map((c) => c.path);
  if (conflicts.length) {
    return json(
      { error: `Remote changed since you pulled: ${conflicts.join(", ")}. Pull, then re-apply your edits.`, conflicts },
      { status: 409 }
    );
  }

  const entries = await Promise.all(
    changes.map(async (c) => {
      if (c.content === null) return { path: c.path, mode: "100644" as const, type: "blob" as const, sha: null };
      const blob = await o.git.createBlob({ owner, repo, content: c.content, encoding: "utf-8" });
      return { path: c.path, mode: "100644" as const, type: "blob" as const, sha: blob.data.sha };
    })
  );
  const newTree = await o.git.createTree({ owner, repo, base_tree: head.data.tree.sha, tree: entries });
  const commit = await o.git.createCommit({ owner, repo, message, tree: newTree.data.sha, parents: [headSha] });
  await o.git.updateRef({ owner, repo, ref: `heads/${branch}`, sha: commit.data.sha });

  const shas: Record<string, string | null> = {};
  for (const e of entries) shas[e.path] = e.sha;
  return json({ commit: commit.data.sha, url: commit.data.html_url, shas });
});
