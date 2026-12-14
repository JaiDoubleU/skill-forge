"use client";
import { lintSkill } from "@/lib/skill";

type Props = {
  skill: string;
  files: Record<string, string>;
  setFiles: (f: Record<string, string>) => void;
  active: string;
  setActive: (p: string) => void;
  dirtyPaths: Set<string>;
};

export default function EditPanel({ skill, files, setFiles, active, setActive, dirtyPaths }: Props) {
  const paths = Object.keys(files).sort((a, b) => (a === "SKILL.md" ? -1 : b === "SKILL.md" ? 1 : a.localeCompare(b)));
  const issues = active === "SKILL.md" ? lintSkill(files["SKILL.md"] ?? "", skill) : [];

  function addFile() {
    const p = window.prompt("New file path inside the skill (e.g. references/tokens.md)")?.trim();
    if (!p) return;
    if (p.startsWith("/") || p.includes("..") || p.includes("\\")) return alert("Bad path");
    if (files[p] !== undefined) return alert("File already exists");
    setFiles({ ...files, [p]: "" });
    setActive(p);
  }
  function removeFile(p: string) {
    if (p === "SKILL.md") return;
    if (!confirm(`Delete ${p}? (applies on next commit)`)) return;
    const next = { ...files };
    delete next[p];
    setFiles(next);
    if (active === p) setActive("SKILL.md");
  }

  return (
    <div className="editor">
      <div>
        <div className="row" style={{ marginBottom: 6 }}>
          <h2 style={{ margin: 0 }}>Files</h2>
          <button className="fit" onClick={addFile}>+ file</button>
        </div>
        <div className="list">
          {paths.map((p) => (
            <button key={p} className={`item ${p === active ? "on" : ""}`} onClick={() => setActive(p)}>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{p}</span>
              <span>
                {dirtyPaths.has(p) && <span className="pill warn">edited</span>}
                {p !== "SKILL.md" && (
                  <span
                    role="button"
                    aria-label={`Delete ${p}`}
                    className="muted"
                    style={{ marginLeft: 6 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFile(p);
                    }}
                  >
                    ×
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
        {issues.length > 0 && (
          <div className="card" style={{ padding: 8 }}>
            {issues.map((i) => (
              <div key={i} className="pill warn" style={{ display: "block", border: "none", padding: 0 }}>
                ⚠ {i}
              </div>
            ))}
          </div>
        )}
        <textarea
          aria-label={`Editing ${active}`}
          spellCheck={false}
          value={files[active] ?? ""}
          onChange={(e) => setFiles({ ...files, [active]: e.target.value })}
        />
      </div>
    </div>
  );
}
