// Pure helpers: frontmatter parsing, linting, evals.json handling. No Node/DOM deps so they test easily.
import type { EvalCase, EvalFile } from "./types";

export const EVALS_PATH = "evals/evals.json";

export function parseFrontmatter(md: string): {
  name?: string;
  description?: string;
  body: string;
  hasFrontmatter: boolean;
} {
  const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { body: md, hasFrontmatter: false };
  const out: { name?: string; description?: string } = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^(name|description):\s*(.*)$/);
    if (kv) out[kv[1] as "name" | "description"] = kv[2].trim().replace(/^["']|["']$/g, "");
  }
  return { ...out, body: m[2], hasFrontmatter: true };
}

export function lintSkill(md: string, folderName?: string): string[] {
  const issues: string[] = [];
  const fm = parseFrontmatter(md);
  if (!fm.hasFrontmatter) return ["SKILL.md needs --- frontmatter with name and description"];
  if (!fm.name) issues.push("frontmatter: name missing");
  else {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(fm.name)) issues.push("name must be kebab-case (a-z, 0-9, -)");
    if (fm.name.length > 64) issues.push("name over 64 chars");
    if (folderName && fm.name !== folderName) issues.push(`name "${fm.name}" differs from folder "${folderName}"`);
  }
  if (!fm.description) issues.push("frontmatter: description missing");
  else {
    if (fm.description.length > 1024) issues.push("description over 1024 chars");
    if (/[<>]/.test(fm.description)) issues.push("description must not contain < or >");
    if (fm.description.length < 40) issues.push("description short: say what it does AND when to use it");
  }
  if (fm.body.trim().length < 20) issues.push("skill body is nearly empty");
  return issues;
}

export function newSkillMd(name: string): string {
  return `---
name: ${name}
description: Explain what this skill does and when Claude should use it. Be specific about triggers.
---

# ${name}

## When to use
- Describe the situations that should trigger this skill.

## Instructions
1. Step one.
2. Step two.
`;
}

export function emptyEvals(): EvalFile {
  return {
    evals: [
      {
        id: "eval-1",
        name: "Basic use",
        prompt: "Write a realistic user request that should trigger this skill.",
        expectations: ["Describe one thing a correct answer must do"],
      },
    ],
  };
}

export function parseEvals(json: string | undefined): { file: EvalFile; error?: string } {
  if (!json || !json.trim()) return { file: { evals: [] } };
  try {
    const raw = JSON.parse(json);
    const list: unknown[] = Array.isArray(raw) ? raw : Array.isArray(raw?.evals) ? raw.evals : [];
    const evals: EvalCase[] = list.map((e, i) => {
      const o = (e ?? {}) as Record<string, unknown>;
      const exp = o.expectations ?? o.expected ?? [];
      return {
        id: String(o.id ?? `eval-${i + 1}`),
        name: String(o.name ?? `Eval ${i + 1}`),
        prompt: String(o.prompt ?? ""),
        expectations: Array.isArray(exp) ? exp.map(String) : [String(exp)],
      };
    });
    return { file: { evals } };
  } catch (e) {
    return { file: { evals: [] }, error: e instanceof Error ? e.message : "invalid JSON" };
  }
}

export function stringifyEvals(f: EvalFile): string {
  return JSON.stringify(f, null, 2) + "\n";
}

// Pull the grading object out of messy model text (fallback if tool-use is not honoured).
export function extractJson<T>(text: string): T | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}
