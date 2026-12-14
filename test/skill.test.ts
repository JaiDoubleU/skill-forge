import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFrontmatter, lintSkill, parseEvals, stringifyEvals, extractJson, newSkillMd } from "../lib/skill.ts";
import { diffLines } from "../lib/diff.ts";

test("frontmatter parses name + description", () => {
  const fm = parseFrontmatter("---\nname: my-skill\ndescription: \"Does a thing. Use when X.\"\n---\nbody here");
  assert.equal(fm.name, "my-skill");
  assert.equal(fm.description, "Does a thing. Use when X.");
  assert.equal(fm.body, "body here");
});

test("new skill template lints clean", () => {
  assert.deepEqual(lintSkill(newSkillMd("shadcn-dashboard"), "shadcn-dashboard"), []);
});

test("lint catches bad name, folder mismatch, angle brackets", () => {
  const md = "---\nname: Bad_Name\ndescription: <b>x</b>\n---\nlong enough body text here ok";
  const issues = lintSkill(md, "other");
  assert.ok(issues.some((i) => i.includes("kebab")));
  assert.ok(issues.some((i) => i.includes("differs from folder")));
  assert.ok(issues.some((i) => i.includes("< or >")));
});

test("lint flags missing frontmatter", () => {
  assert.equal(lintSkill("no frontmatter").length, 1);
});

test("evals parse: object, bare array, alias key, bad json", () => {
  assert.equal(parseEvals('{"evals":[{"id":"a","name":"n","prompt":"p","expectations":["x"]}]}').file.evals[0].id, "a");
  assert.equal(parseEvals('[{"prompt":"p","expected":"only"}]').file.evals[0].expectations[0], "only");
  assert.ok(parseEvals("{nope").error);
  assert.equal(parseEvals("").file.evals.length, 0);
});

test("evals roundtrip", () => {
  const f = { evals: [{ id: "1", name: "n", prompt: "p", expectations: ["a", "b"] }] };
  assert.deepEqual(parseEvals(stringifyEvals(f)).file, f);
});

test("extractJson tolerates prose around json", () => {
  assert.deepEqual(extractJson('here: {"a":1} done'), { a: 1 });
  assert.equal(extractJson("nothing"), null);
});

test("diff marks add/remove/keep", () => {
  const d = diffLines("a\nb\nc", "a\nX\nc");
  assert.deepEqual(
    d.map((l) => l.t + l.s),
    [" a", "-b", "+X", " c"]
  );
});
