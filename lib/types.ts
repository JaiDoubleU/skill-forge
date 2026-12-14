export type RepoRef = { repo: string; branch: string }; // repo = "owner/name"

export type SkillFile = {
  path: string; // relative to the skill folder, e.g. "SKILL.md", "evals/evals.json"
  content: string;
  sha: string | null; // blob sha at load time (null = new file)
};

export type EvalCase = {
  id: string;
  name: string;
  prompt: string;
  expectations: string[];
};

export type EvalFile = { evals: EvalCase[] };

export type Grade = { expectation: string; pass: boolean; reason: string };

export type EvalRunResult = {
  output: string;
  grades: Grade[];
  passed: boolean;
};

export type FileChange = {
  path: string; // full repo path
  content: string | null; // null = delete
  baseSha: string | null; // blob sha the client loaded (null = new file)
};
