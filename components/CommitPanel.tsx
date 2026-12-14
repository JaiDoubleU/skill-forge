"use client";
import { useMemo, useState } from "react";
import { diffLines } from "@/lib/diff";

export type Change = { path: string; kind: "added" | "modified" | "deleted"; before: string; after: string };

type Props = {
  skill: string;
  changes: Change[];
  busy: boolean;
  onCommit: (message: string) => void;
  onPull: () => void;
};

export default function CommitPanel({ skill, changes, busy, onCommit, onPull }: Props) {
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const msg = message.trim() || `skill(${skill}): update`;

  return (
    <div>
      <div className="card">
        <h2>Changes ({changes.length})</h2>
        {changes.length === 0 && <div className="muted">Nothing to commit. Edit files, then come back.</div>}
        {changes.map((c) => (
          <div key={c.path} style={{ marginBottom: 6 }}>
            <button className="ghost" onClick={() => setOpen(open === c.path ? null : c.path)} aria-expanded={open === c.path}>
              {open === c.path ? "▾" : "▸"} {c.path}
            </button>{" "}
            <span className={`pill ${c.kind === "deleted" ? "bad" : c.kind === "added" ? "ok" : "warn"}`}>{c.kind}</span>
            {open === c.path && <Diff before={c.before} after={c.after} />}
          </div>
        ))}
      </div>
      <div className="card">
        <label htmlFor="msg">Commit message</label>
        <input id="msg" value={message} placeholder={`skill(${skill}): update`} onChange={(e) => setMessage(e.target.value)} />
        <div className="row" style={{ marginTop: 10 }}>
          <button className="primary" disabled={busy || changes.length === 0} onClick={() => onCommit(msg)}>
            Commit &amp; push
          </button>
          <button disabled={busy} onClick={onPull}>
            Pull (discard local edits)
          </button>
        </div>
        <div className="muted" style={{ marginTop: 8 }}>
          Push is one atomic commit. If a file changed on GitHub since you pulled, push is refused so nothing gets overwritten.
        </div>
      </div>
    </div>
  );
}

function Diff({ before, after }: { before: string; after: string }) {
  const lines = useMemo(() => diffLines(before, after), [before, after]);
  return (
    <div className="diff" role="region" aria-label="diff">
      {lines.map((l, i) => (
        <div key={i} className={l.t === "+" ? "p" : l.t === "-" ? "m" : ""}>
          {l.t} {l.s}
        </div>
      ))}
    </div>
  );
}
