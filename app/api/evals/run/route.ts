import { handle, json } from "@/lib/api";
import { requireSession } from "@/lib/session";
import { runEval } from "@/lib/anthropic";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Run ONE eval (client loops, so progress shows and each call stays under the time limit).
export const POST = handle(async (req: Request) => {
  await requireSession();
  const b = (await req.json()) as {
    files?: Record<string, string>;
    prompt?: string;
    expectations?: string[];
    baseline?: boolean;
  };
  if (!b.files || !b.prompt?.trim()) return json({ error: "files and prompt required" }, { status: 400 });
  const expectations = (b.expectations ?? []).map((s) => s.trim()).filter(Boolean);
  if (!expectations.length) return json({ error: "add at least one expectation" }, { status: 400 });
  const result = await runEval({
    files: b.files,
    prompt: b.prompt,
    expectations,
    baseline: b.baseline === true,
  });
  return json(result);
});
