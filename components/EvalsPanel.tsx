"use client";
import { useMemo, useRef, useState } from "react";
import { EVALS_PATH, emptyEvals, parseEvals, stringifyEvals } from "@/lib/skill";
import type { EvalCase, EvalRunResult } from "@/lib/types";

type Slot = { state: "idle" | "running" | "done" | "error"; res?: EvalRunResult; error?: string };
type Row = { skill: Slot; baseline: Slot };
const idle: Slot = { state: "idle" };

type Props = { files: Record<string, string>; setFiles: (f: Record<string, string>) => void };

export default function EvalsPanel({ files, setFiles }: Props) {
  const { file, error } = useMemo(() => parseEvals(files[EVALS_PATH]), [files]);
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [withBaseline, setWithBaseline] = useState(false);
  const [running, setRunning] = useState(false);
  const filesRef = useRef(files);
  filesRef.current = files;

  const save = (evals: EvalCase[]) => setFiles({ ...files, [EVALS_PATH]: stringifyEvals({ evals }) });
  const update = (i: number, patch: Partial<EvalCase>) =>
    save(file.evals.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  const add = () => {
    const n = file.evals.length + 1;
    save([...file.evals, { id: `eval-${Date.now().toString(36)}`, name: `Eval ${n}`, prompt: "", expectations: [""] }]);
  };
  const remove = (i: number) => save(file.evals.filter((_, j) => j !== i));
  const seed = () => setFiles({ ...files, [EVALS_PATH]: stringifyEvals(emptyEvals()) });

  const setSlot = (id: string, which: "skill" | "baseline", slot: Slot) =>
    setRows((r) => ({ ...r, [id]: { ...(r[id] ?? { skill: idle, baseline: idle }), [which]: slot } }));

  async function runSlot(c: EvalCase, which: "skill" | "baseline") {
    setSlot(c.id, which, { state: "running" });
    const skillFiles = Object.fromEntries(Object.entries(filesRef.current).filter(([p]) => !p.startsWith("evals/")));
    try {
      const r = await fetch("/api/evals/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          files: which === "baseline" ? {} : skillFiles,
          prompt: c.prompt,
          expectations: c.expectations,
          baseline: which === "baseline",
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || r.statusText);
      setSlot(c.id, which, { state: "done", res: j as EvalRunResult });
    } catch (e) {
      setSlot(c.id, which, { state: "error", error: e instanceof Error ? e.message : "failed" });
    }
  }

  async function runCases(cases: EvalCase[]) {
    setRunning(true);
    const jobs = cases.flatMap((c) => [() => runSlot(c, "skill"), ...(withBaseline ? [() => runSlot(c, "baseline")] : [])]);
    let next = 0;
    const worker = async () => {
      while (next < jobs.length) await jobs[next++]();
    };
    await Promise.all([worker(), worker(), worker()]);
    setRunning(false);
  }

  const done = (k: "skill" | "baseline") => file.evals.filter((e) => rows[e.id]?.[k].state === "done");
  const passes = (k: "skill" | "baseline") => done(k).filter((e) => rows[e.id][k].res!.passed).length;

  if (error)
    return (
      <div className="card">
        <div className="err">evals/evals.json is not valid JSON: {error}</div>
        <div className="muted">Fix it in the Edit tab, or reset it.</div>
        <button onClick={seed}>Reset evals file</button>
      </div>
    );

  return (
    <div>
      <div className="card">
        <div className="row">
          <button className="primary fit" disabled={running || file.evals.length === 0} onClick={() => runCases(file.evals)}>
            {running ? "Running…" : `Run all (${file.evals.length})`}
          </button>
          <label style={{ display: "flex", gap: 6, alignItems: "center", margin: 0 }} className="fit">
            <input type="checkbox" style={{ width: "auto" }} checked={withBaseline} onChange={(e) => setWithBaseline(e.target.checked)} />
            also run baseline (no skill)
          </label>
          <span />
          <button className="fit" onClick={add}>+ eval</button>
        </div>
        {done("skill").length > 0 && (
          <div style={{ marginTop: 10 }}>
            With skill: <b>{passes("skill")}/{done("skill").length}</b> passed
            {done("baseline").length > 0 && (
              <>
                {" · "}Baseline: <b>{passes("baseline")}/{done("baseline").length}</b>
                {" · "}Lift: <b>{passes("skill") - passes("baseline") >= 0 ? "+" : ""}{passes("skill") - passes("baseline")}</b>
              </>
            )}
          </div>
        )}
        <div className="muted" style={{ marginTop: 6 }}>
          Each eval: run the prompt with your skill loaded, then Claude grades the output against your expectations. Saved in evals/evals.json and committed with the skill.
        </div>
      </div>

      {file.evals.length === 0 && (
        <div className="card">
          No evals yet. <button onClick={seed}>Add starter eval</button>
        </div>
      )}

      {file.evals.map((c, i) => {
        const row = rows[c.id];
        return (
          <div className="card" key={c.id}>
            <div className="row">
              <input aria-label="Eval name" value={c.name} onChange={(e) => update(i, { name: e.target.value })} />
              <button className="fit" disabled={running} onClick={() => runCases([c])}>Run</button>
              <button className="fit ghost" aria-label="Delete eval" onClick={() => remove(i)}>×</button>
            </div>
            <label style={{ marginTop: 8 }}>Prompt (what a user would ask)</label>
            <textarea value={c.prompt} onChange={(e) => update(i, { prompt: e.target.value })} />
            <label style={{ marginTop: 8 }}>Expectations (one per line — each must be checkable from the output)</label>
            <textarea value={c.expectations.join("\n")} onChange={(e) => update(i, { expectations: e.target.value.split("\n") })} />
            {row && (["skill", "baseline"] as const).map((k) => (row[k].state === "idle" ? null : <Result key={k} label={k === "skill" ? "With skill" : "Baseline"} slot={row[k]} />))}
          </div>
        );
      })}
    </div>
  );
}

function Result({ label, slot }: { label: string; slot: Slot }) {
  if (slot.state === "running") return <div className="muted" style={{ marginTop: 8 }}>{label}: running…</div>;
  if (slot.state === "error") return <div className="err" style={{ marginTop: 8 }}>{label}: {slot.error}</div>;
  const r = slot.res!;
  return (
    <details style={{ marginTop: 8 }}>
      <summary>
        {label}: <span className={`pill ${r.passed ? "ok" : "bad"}`}>{r.passed ? "pass" : "fail"}</span>{" "}
        <span className="muted">{r.grades.filter((g) => g.pass).length}/{r.grades.length} expectations</span>
      </summary>
      {r.grades.map((g, i) => (
        <div key={i} style={{ margin: "4px 0" }}>
          <span className={`pill ${g.pass ? "ok" : "bad"}`}>{g.pass ? "✓" : "✗"}</span> {g.expectation}
          <div className="muted" style={{ marginLeft: 28 }}>{g.reason}</div>
        </div>
      ))}
      <pre className="out">{r.output}</pre>
    </details>
  );
}
