import Anthropic from "@anthropic-ai/sdk";
import { HttpError } from "./session";
import { extractJson } from "./skill";
import type { EvalRunResult, Grade } from "./types";

function client() {
  if (!process.env.ANTHROPIC_API_KEY) throw new HttpError(500, "ANTHROPIC_API_KEY not set on server");
  return new Anthropic();
}

const MODEL = () => process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
const JUDGE = () => process.env.ANTHROPIC_JUDGE_MODEL || MODEL();

function skillSystem(files: Record<string, string>): string {
  const skillMd = files["SKILL.md"] ?? "";
  const refs = Object.entries(files)
    .filter(([p]) => p !== "SKILL.md" && !p.startsWith("evals/"))
    .map(([p, c]) => `<reference_file path="${p}">\n${c}\n</reference_file>`)
    .join("\n");
  return [
    "You are Claude. You have one skill available. A skill is a set of instructions you MUST follow when the user's task matches its description.",
    "If the task matches, follow the skill closely. If it does not match, ignore it and answer normally.",
    `<skill>\n${skillMd}\n</skill>`,
    refs ? `<skill_reference_files>\n${refs}\n</skill_reference_files>` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export async function runEval(args: {
  files: Record<string, string>;
  prompt: string;
  expectations: string[];
  baseline: boolean;
}): Promise<EvalRunResult> {
  const c = client();
  const total = Object.values(args.files).reduce((n, s) => n + s.length, 0);
  if (total > 300_000) throw new HttpError(413, "skill files too large (300KB max)");

  // 1. produce output
  const gen = await c.messages.create({
    model: MODEL(),
    max_tokens: 4000,
    ...(args.baseline ? {} : { system: skillSystem(args.files) }),
    messages: [{ role: "user", content: args.prompt }],
  });
  const output = gen.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();

  // 2. judge against expectations (forced tool call = structured JSON)
  const judge = await c.messages.create({
    model: JUDGE(),
    max_tokens: 2000,
    system:
      "You are a strict, fair grader. For each expectation decide pass or fail using ONLY the response text. " +
      "Pass only if clearly satisfied. Give a one-sentence reason quoting or pointing to evidence.",
    tools: [
      {
        name: "report_grades",
        description: "Report one grade per expectation, in order.",
        input_schema: {
          type: "object",
          properties: {
            grades: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  expectation: { type: "string" },
                  pass: { type: "boolean" },
                  reason: { type: "string" },
                },
                required: ["expectation", "pass", "reason"],
              },
            },
          },
          required: ["grades"],
        },
      },
    ],
    tool_choice: { type: "tool", name: "report_grades" },
    messages: [
      {
        role: "user",
        content:
          `<user_request>\n${args.prompt}\n</user_request>\n\n<response>\n${output}\n</response>\n\n` +
          `<expectations>\n${args.expectations.map((e, i) => `${i + 1}. ${e}`).join("\n")}\n</expectations>`,
      },
    ],
  });

  let grades: Grade[] | undefined;
  for (const b of judge.content) {
    if (b.type === "tool_use") grades = (b.input as { grades?: Grade[] }).grades;
  }
  if (!grades) {
    const text = judge.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    grades = extractJson<{ grades: Grade[] }>(text)?.grades;
  }
  if (!grades) throw new HttpError(502, "judge returned no grades");

  // Align to expectations so a short/garbled judge answer cannot silently pass.
  const aligned: Grade[] = args.expectations.map((exp, i) => {
    const g = grades![i];
    return g
      ? { expectation: exp, pass: g.pass === true, reason: String(g.reason ?? "") }
      : { expectation: exp, pass: false, reason: "judge gave no grade" };
  });
  return { output, grades: aligned, passed: aligned.length > 0 && aligned.every((g) => g.pass) };
}
