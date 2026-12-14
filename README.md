# Skill Forge

Write custom AI skills, test them with evals, sync with GitHub. Next.js app for Vercel.

## What it does
- **Sync**: sign in with GitHub, pick repo + branch, pull a skill folder, edit, commit and push (one atomic commit). Create branches. Push refuses if GitHub changed since you pulled (no silent overwrite).
- **Edit**: `SKILL.md` + any extra files (references, tokens, layouts). Live lint: kebab-case name, description length, no `<>`, folder/name match.
- **Evals**: stored in the skill at `evals/evals.json`, committed with the skill. Each eval = prompt + expectations. Run loads the skill into Claude, answers the prompt, then a judge call grades each expectation pass/fail with a reason. Optional baseline run (no skill) shows lift.

## Repo layout it expects
```
skills/
  my-skill/
    SKILL.md
    evals/evals.json
    references/...
```
Folder is configurable in the sidebar.

## evals.json
```json
{ "evals": [
  { "id": "e1", "name": "Dashboard page",
    "prompt": "Build a settings page with tabs",
    "expectations": ["Uses only tokens from tokens.md", "Uses the Tabs component, not custom divs"] }
] }
```
Write expectations that can be checked from the output text. Vague ones grade randomly.

## Setup
1. GitHub: Settings > Developer settings > OAuth Apps > New. Callback URL `https://YOUR-APP.vercel.app/api/auth/callback` (local: `http://localhost:3000/api/auth/callback`). Scope used: `repo`.
2. Copy `.env.example` to `.env.local`, fill in values.
3. `npm install && npm run dev`

## Deploy (Vercel)
1. Push this folder to a GitHub repo, import in Vercel.
2. Add env vars: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `AUTH_SECRET`, `ANTHROPIC_API_KEY`.
3. **Set `ALLOWED_GITHUB_USERS=your-login`.** Without it anyone with the URL can sign in and burn your API credits.
4. Update the OAuth app callback to the Vercel URL.

## Limits
- Eval run is one request per eval (60s cap). Very long outputs may time out; shorten prompts.
- Text files only, 200KB each, 60 files per skill. Binary files are left untouched.
- Eval grading is Claude judging Claude: good for regressions and comparisons, not proof. Spot-check failures.
- Tokens live in an encrypted httpOnly cookie, 7 days.

## Tests
`npm test` (helpers) and `npm run typecheck`.
