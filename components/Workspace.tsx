"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import EditPanel from "./EditPanel";
import EvalsPanel from "./EvalsPanel";
import CommitPanel, { type Change } from "./CommitPanel";
import { EVALS_PATH, emptyEvals, newSkillMd, parseEvals, stringifyEvals } from "@/lib/skill";
import type { FileChange, SkillFile } from "@/lib/types";

type RepoInfo = { full_name: string; default_branch: string; private: boolean; can_push: boolean };
type Base = Record<string, { content: string; sha: string | null }>;
type Tab = "edit" | "evals" | "commit";

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || r.statusText), { status: r.status });
  return j as T;
}
const post = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

// Drop blank expectations/evals so committed JSON stays clean.
function normalizeForCommit(path: string, content: string): string {
  if (path !== EVALS_PATH) return content;
  const { file, error } = parseEvals(content);
  if (error) return content;
  return stringifyEvals({
    evals: file.evals.map((e) => ({ ...e, expectations: e.expectations.map((x) => x.trim()).filter(Boolean) })),
  });
}

export default function Workspace() {
  const [me, setMe] = useState<string | null | undefined>(undefined);
  const [repos, setRepos] = useState<RepoInfo[]>([]);
  const [repo, setRepo] = useState("");
  const [branches, setBranches] = useState<string[]>([]);
  const [branch, setBranch] = useState("");
  const [dir, setDir] = useState("skills");
  const [skills, setSkills] = useState<string[]>([]);
  const [skill, setSkill] = useState<string | null>(null);
  const [files, setFiles] = useState<Record<string, string>>({});
  const [base, setBase] = useState<Base>({});
  const [active, setActive] = useState("SKILL.md");
  const [tab, setTab] = useState<Tab>("edit");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);

  const say = (text: string, bad = false) => setNote({ text, bad });
  const fail = useCallback((e: unknown) => {
    if ((e as { status?: number })?.status === 401) setMe(null);
    setNote({ text: e instanceof Error ? e.message : "Something failed", bad: true });
  }, []);

  // ---- change tracking
  const changes: Change[] = useMemo(() => {
    const out: Change[] = [];
    for (const [p, after] of Object.entries(files)) {
      const b = base[p];
      if (!b) out.push({ path: p, kind: "added", before: "", after });
      else if (b.content !== after) out.push({ path: p, kind: "modified", before: b.content, after });
    }
    for (const [p, b] of Object.entries(base)) if (!(p in files)) out.push({ path: p, kind: "deleted", before: b.content, after: "" });
    return out.sort((a, b) => a.path.localeCompare(b.path));
  }, [files, base]);
  const dirtyPaths = useMemo(() => new Set(changes.map((c) => c.path)), [changes]);
  const dirty = changes.length > 0;
  const guard = () => !dirty || confirm("You have uncommitted edits. Discard them?");

  // ---- boot
  useEffect(() => {
    api<{ login: string | null }>("/api/me").then((m) => setMe(m.login)).catch(() => setMe(null));
    setRepo(localStorage.getItem("sf.repo") ?? "");
    setBranch(localStorage.getItem("sf.branch") ?? "");
    setDir(localStorage.getItem("sf.dir") ?? "skills");
    const err = new URLSearchParams(window.location.search).get("auth_error");
    if (err) {
      const why: Record<string, string> = {
        state: "Sign-in check failed (state mismatch). Try again.",
        token: "GitHub did not return a token. Check client id/secret.",
        user: "Could not read your GitHub profile.",
        not_allowed: "Your GitHub account is not on ALLOWED_GITHUB_USERS.",
      };
      setNote({ text: why[err] ?? "Sign-in failed.", bad: true });
      window.history.replaceState(null, "", "/");
    }
  }, []);

  useEffect(() => {
    if (!me) return;
    api<{ repos: RepoInfo[] }>("/api/repos").then((r) => setRepos(r.repos)).catch(fail);
  }, [me, fail]);

  useEffect(() => {
    if (!me || !repo) return;
    api<{ branches: string[] }>(`/api/branches?repo=${encodeURIComponent(repo)}`)
      .then((r) => {
        setBranches(r.branches);
        setBranch((b) => (r.branches.includes(b) ? b : repos.find((x) => x.full_name === repo)?.default_branch ?? r.branches[0] ?? ""));
      })
      .catch(fail);
  }, [me, repo, repos, fail]);

  const loadSkills = useCallback(async () => {
    if (!repo || !branch) return;
    try {
      const r = await api<{ skills: string[] }>(`/api/skills?repo=${encodeURIComponent(repo)}&branch=${encodeURIComponent(branch)}&dir=${encodeURIComponent(dir)}`);
      setSkills(r.skills);
    } catch (e) {
      setSkills([]);
      fail(e);
    }
  }, [repo, branch, dir, fail]);
  useEffect(() => {
    if (me) loadSkills();
  }, [me, loadSkills]);

  // ---- actions
  async function openSkill(name: string, force = false) {
    if (!force && !guard()) return;
    setBusy(true);
    try {
      const r = await api<{ files: SkillFile[]; skipped: number }>(
        `/api/skill?repo=${encodeURIComponent(repo)}&branch=${encodeURIComponent(branch)}&dir=${encodeURIComponent(dir)}&name=${encodeURIComponent(name)}`
      );
      const f: Record<string, string> = {};
      const b: Base = {};
      for (const x of r.files) {
        f[x.path] = x.content;
        b[x.path] = { content: x.content, sha: x.sha };
      }
      setFiles(f);
      setBase(b);
      setSkill(name);
      setActive("SKILL.md");
      say(`Pulled ${name} from ${repo}@${branch}${r.skipped ? ` (${r.skipped} non-text/large files skipped, left untouched)` : ""}`);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  function newSkill() {
    if (!guard()) return;
    const name = window.prompt("Skill name (kebab-case, e.g. shadcn-dashboard)")?.trim();
    if (!name) return;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) return say("Name must be kebab-case: a-z, 0-9, dashes", true);
    if (skills.includes(name)) return say("Skill already exists. Open it from the list.", true);
    setFiles({ "SKILL.md": newSkillMd(name), [EVALS_PATH]: stringifyEvals(emptyEvals()) });
    setBase({});
    setSkill(name);
    setActive("SKILL.md");
    setTab("edit");
    say(`New skill ${name}. Not in GitHub until you commit.`);
  }

  async function commit(message: string) {
    if (!skill) return;
    setBusy(true);
    try {
      const prefix = `${dir}/${skill}/`;
      const payload: FileChange[] = changes.map((c) => ({
        path: prefix + c.path,
        content: c.kind === "deleted" ? null : normalizeForCommit(c.path, c.after),
        baseSha: base[c.path]?.sha ?? null,
      }));
      const r = await api<{ commit: string; url: string; shas: Record<string, string | null> }>(
        "/api/commit",
        post({ repo, branch, message, changes: payload })
      );
      const nb: Base = {};
      const nf: Record<string, string> = { ...files };
      for (const [p, content] of Object.entries(files)) {
        const norm = normalizeForCommit(p, content);
        nf[p] = norm;
        const changed = dirtyPaths.has(p);
        nb[p] = changed ? { content: norm, sha: r.shas[prefix + p] ?? null } : base[p];
      }
      setFiles(nf);
      setBase(nb);
      if (!skills.includes(skill)) setSkills([...skills, skill].sort());
      say(`Pushed ${r.commit.slice(0, 7)} to ${branch}`);
      setTab("edit");
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function newBranch() {
    const name = window.prompt(`New branch name (from ${branch})`)?.trim();
    if (!name) return;
    try {
      await api("/api/branches", post({ repo, name, from: branch }));
      setBranches((b) => [...b, name]);
      pickBranch(name, true);
    } catch (e) {
      fail(e);
    }
  }

  function pickRepo(r: string) {
    if (!guard()) return;
    setRepo(r);
    setBranch("");
    setSkill(null);
    setFiles({});
    setBase({});
    localStorage.setItem("sf.repo", r);
  }
  function pickBranch(b: string, force = false) {
    if (!force && !guard()) return;
    setBranch(b);
    setSkill(null);
    setFiles({});
    setBase({});
    localStorage.setItem("sf.branch", b);
  }

  // ---- render
  if (me === undefined) return <div className="center">Loading…</div>;
  if (me === null)
    return (
      <div className="center">
        <div>
          <h1>Skill Forge</h1>
          <p className="muted">Write AI skills, test them with evals, sync with GitHub.</p>
          <p>
            <a href="/api/auth/login">
              <button className="primary">Connect GitHub</button>
            </a>
          </p>
          {note?.bad && <p className="err">{note.text}</p>}
        </div>
      </div>
    );

  const writable = repos.find((r) => r.full_name === repo)?.can_push !== false;

  return (
    <div className="app">
      <aside className="side">
        <div className="row">
          <h1>Skill Forge</h1>
          <button
            className="ghost fit"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" });
              setMe(null);
            }}
          >
            {me} · sign out
          </button>
        </div>

        <div>
          <label htmlFor="repo">Repository</label>
          <select id="repo" value={repo} onChange={(e) => pickRepo(e.target.value)}>
            <option value="">Choose a repo…</option>
            {repos.map((r) => (
              <option key={r.full_name} value={r.full_name}>
                {r.full_name}
                {r.private ? " 🔒" : ""}
              </option>
            ))}
          </select>
        </div>
        {repo && (
          <div>
            <label htmlFor="branch">Branch</label>
            <div className="row">
              <select id="branch" value={branch} onChange={(e) => pickBranch(e.target.value)}>
                {branches.map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
              <button className="fit" onClick={newBranch} title="New branch from current">+</button>
            </div>
            {!writable && <div className="err">No push access to this repo.</div>}
          </div>
        )}
        <div>
          <label htmlFor="dir">Skills folder</label>
          <input
            id="dir"
            value={dir}
            onChange={(e) => {
              setDir(e.target.value);
              localStorage.setItem("sf.dir", e.target.value);
            }}
          />
        </div>

        <div>
          <div className="row" style={{ marginBottom: 6 }}>
            <h2 style={{ margin: 0 }}>Skills</h2>
            <button className="fit" onClick={loadSkills} title="Refresh list">↻</button>
            <button className="fit" disabled={!repo || !branch} onClick={newSkill}>+ new</button>
          </div>
          <div className="list">
            {skills.map((s) => (
              <button key={s} className={`item ${s === skill ? "on" : ""}`} onClick={() => openSkill(s)}>
                {s}
              </button>
            ))}
            {skill && !skills.includes(skill) && <button className="item on">{skill} <span className="pill warn">new</span></button>}
            {repo && skills.length === 0 && !skill && <div className="muted">No {dir}/*/SKILL.md on this branch yet.</div>}
          </div>
        </div>
      </aside>

      <main className="main">
        <div className="top">
          <strong>{skill ?? "No skill open"}</strong>
          {dirty && <span className="pill warn">{changes.length} uncommitted</span>}
          {skill && (
            <div className="tabs" role="tablist">
              {(["edit", "evals", "commit"] as Tab[]).map((t) => (
                <button key={t} role="tab" aria-selected={tab === t} className={`tab ${tab === t ? "on" : ""}`} onClick={() => setTab(t)}>
                  {t === "edit" ? "Edit" : t === "evals" ? "Evals" : `Commit${dirty ? ` (${changes.length})` : ""}`}
                </button>
              ))}
            </div>
          )}
          {busy && <span className="muted">working…</span>}
        </div>
        {note && (
          <div className={`toast ${note.bad ? "err" : ""}`} role="status">
            {note.text}
          </div>
        )}
        <div className="content">
          {!skill && <div className="muted">Pick a repo and branch, then open or create a skill.</div>}
          {skill && tab === "edit" && (
            <EditPanel skill={skill} files={files} setFiles={setFiles} active={active} setActive={setActive} dirtyPaths={dirtyPaths} />
          )}
          {skill && tab === "evals" && <EvalsPanel files={files} setFiles={setFiles} />}
          {skill && tab === "commit" && (
            <CommitPanel
              skill={skill}
              changes={changes}
              busy={busy || !writable}
              onCommit={commit}
              onPull={() => {
                if (!skills.includes(skill)) return say("Skill is not on GitHub yet, nothing to pull.", true);
                if (!dirty || confirm("Discard local edits and pull from GitHub?")) openSkill(skill, true);
              }}
            />
          )}
        </div>
      </main>
    </div>
  );
}
