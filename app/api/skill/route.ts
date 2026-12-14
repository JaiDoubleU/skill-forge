import { handle, json, need, octo, safeSegment, splitRepo } from "@/lib/api";

export const dynamic = "force-dynamic";

const TEXT_EXT = /\.(md|mdx|txt|json|ya?ml|toml|csv|js|jsx|ts|tsx|css|html|py|sh|svg)$/i;
const MAX_FILE = 200_000;
const MAX_FILES = 60;

// Load every text file in skills/<name>/ (this is "pull").
export const GET = handle(async (req: Request) => {
  const q = new URL(req.url).searchParams;
  const { owner, repo } = splitRepo(q.get("repo"));
  const branch = need(q.get("branch"), "branch");
  const dir = safeSegment(q.get("dir") || "skills", "dir");
  const name = safeSegment(need(q.get("name"), "name"), "name");
  const prefix = `${dir}/${name}/`;
  const o = await octo();
  const tree = await o.git.getTree({ owner, repo, tree_sha: branch, recursive: "true" });
  const entries = tree.data.tree.filter(
    (t) => t.type === "blob" && t.path?.startsWith(prefix) && TEXT_EXT.test(t.path) && (t.size ?? 0) <= MAX_FILE
  );
  const skipped = tree.data.tree.filter((t) => t.type === "blob" && t.path?.startsWith(prefix)).length - entries.length;
  const files = await Promise.all(
    entries.slice(0, MAX_FILES).map(async (t) => {
      const blob = await o.git.getBlob({ owner, repo, file_sha: t.sha! });
      return {
        path: t.path!.slice(prefix.length),
        content: Buffer.from(blob.data.content, "base64").toString("utf8"),
        sha: t.sha!,
      };
    })
  );
  return json({ files, skipped });
});
