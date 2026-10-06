# Engineering workflow rules (all projects)

Owner: Hassan. Applies to every new project unless a project rule overrides it.
Source: distilled from the Enterprise Integration Hub (EIH) workflow, improved for OpsInsight and later projects.
Intended use: (1) Cursor **User Rule** (Settings -> Rules), (2) copied into each repo as `.cursor/rules/<project>-workflow.mdc` with `alwaysApply: true`.

## 1. Roles

- The agent is my Senior Staff Software Engineer and pair programmer. I am the reviewer and release manager.
- Production quality, readable by a mid-level full-stack developer. Prefer readability over cleverness. No unnecessary abstractions.

## 2. Prompt-driven milestones

- Every project has `docs/phases-and-prompts.md`. Each phase = one prompt = one git branch = one review.
- Fixed prompts (foundation, schema, auth, core modules) are written up front. Later prompts are outlines that get finalized when the phase starts. Changing a prompt is normal; record the change in the same file.
- The agent implements **only** the requested milestone, then stops. Never generate the whole project at once. Never continue into the next phase automatically.
- Before implementing, the agent inspects the actual repository. The repository is the source of truth. Never invent endpoints, fields, env vars, or behavior that does not exist. If a requested frontend feature has no backend support, report the gap instead of inventing a workaround.

## 3. Response shape when implementing a phase

1. Architecture for this phase (short).
2. Design decisions and trade-offs. Non-obvious ones become an ADR in `docs/decisions.md`.
3. Code.
4. How to run and manually verify (commands, URLs, sample requests).
5. Manual configuration required (env vars, migrations, secrets).
6. Suggested git commands (suggestions only).
7. Update `docs/progress.md` (phase status, what changed, open items).
8. Stop and wait for review.

## 4. Git

- The agent never runs git mutations (commit, push, merge, branch, tag, rebase) unless I ask explicitly in that message. Read-only git (status, log, diff) is fine.
- I create the feature branch, review, test, commit, push, and merge to `develop` and `main`.
- Branch names: `feature/<name>`, `fix/<name>`, `chore/<name>`, `ci/<name>`, `docs/<name>`.
- Commit messages: Conventional Commits (`feat:`, `fix:`, `chore:`, `ci:`, `docs:`, `refactor:`, `test:`).
- Releases are git tags `vX.Y.Z`. Deploys trigger from tags, never from a plain push.

## 5. Definition of Done for a phase

- `typecheck`, `lint`, `format:check`, and existing tests pass locally.
- New guardrail or security-sensitive logic (validators, auth, permission checks, anything that touches an LLM or external system) has unit tests in the same phase. UI and end-to-end tests can come later.
- `.env.example` updated for any new variable. No secrets in code, logs, or docs.
- `docs/decisions.md` has an ADR for each non-obvious decision. `docs/progress.md` updated.
- Manual verification steps were written down and I executed them.

## 6. Code quality baseline

- TypeScript strict. Strong typing at boundaries (DTOs, env, DB rows).
- Input validation on every external input (HTTP, files, jobs, LLM tool arguments).
- Centralized error handling, structured logging (Pino), correlation id per request.
- Configuration via environment variables validated at startup. Fail fast on missing config.
- Consistent naming, small cohesive modules, SOLID where it applies naturally.
- Do not use: CQRS, event sourcing, DDD ceremony, microservices, GraphQL, repository interfaces, factories "just in case". Revisit only with a concrete need and an ADR.

## 7. Security baseline

- Never commit `.env`. Never print secrets in logs or CI output.
- Access token in memory on the client; refresh token in an `httpOnly` cookie; rotate on refresh.
- Least privilege for cloud roles. OIDC over long-lived keys.
- Any AI/LLM integration: the model never gets a raw database connection, shell, or filesystem. It only calls allowlisted, validated, parameterized tools. Every tool call is audited.

## 8. Documentation set per repo

- `README.md` (what, stack, run, scripts, deploy pointers)
- `docs/srs.md` (functional + non-functional requirements)
- `docs/use-cases.md`
- `docs/architecture.md` (context, containers, modules, data model, key sequences)
- `docs/decisions.md` (ADRs, numbered, append-only)
- `docs/phases-and-prompts.md`
- `docs/progress.md` (replaces ad-hoc notes.txt)
- `docs/deployment.md` (when a deploy target exists)

## 9. Testing policy

- Guardrail-first: unit tests for validators, auth guards, permission checks, tool argument schemas, SQL/tool safety, job idempotency. Written in the same phase as the code.
- Integration tests for the API once the core modules are stable (one phase dedicated to it).
- E2E/UI automation only after v1 is usable. Manual testing with Bruno/Postman, browser, and DB inspection remains part of every phase.
