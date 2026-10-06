# OpsInsight: Use cases (v1)

## Use case diagram

```mermaid
flowchart LR
  admin([Admin])
  viewer([Viewer])
  llm([LLM provider])
  worker([Report worker])

  subgraph sys [OpsInsight]
    uc01[UC-01 Sign in]
    uc02[UC-02 Manage users]
    uc03[UC-03 Browse datasets]
    uc04[UC-04 Upload CSV dataset]
    uc05[UC-05 Select active dataset]
    uc06[UC-06 Ask a question]
    uc07[UC-07 Review how an answer was computed]
    uc08[UC-08 Generate weekly report]
    uc09[UC-09 View and download reports]
    uc10[UC-10 Browse activity log]
  end

  admin --> uc01
  admin --> uc02
  admin --> uc03
  admin --> uc04
  admin --> uc05
  admin --> uc06
  admin --> uc07
  admin --> uc08
  admin --> uc09
  admin --> uc10
  viewer --> uc01
  viewer --> uc03
  viewer --> uc05
  viewer --> uc06
  viewer --> uc07
  viewer --> uc08
  viewer --> uc09
  uc06 -.-> llm
  uc08 -.-> worker
  worker -.-> llm
```

## Use case specifications

### UC-01 Sign in

- Actors: Admin, Viewer
- Precondition: user exists and is active
- Main flow: user submits email and password; system verifies bcrypt hash; returns access token in body and sets refresh cookie; client stores access token in memory; redirect to Home.
- Alternative: invalid credentials -> generic 401, rate limit after N failures.
- Postcondition: session established; `GET /auth/me` returns role.
- Requirements: FR-AUTH-1..4, NFR-SEC-1, NFR-SEC-7

### UC-02 Manage users

- Actor: Admin
- Main flow: list users; create user with role; deactivate; trigger password reset (temporary password shown once).
- Alternative: cannot deactivate self; cannot remove last admin.
- Requirements: FR-AUTH-5

### UC-03 Browse datasets

- Actors: Admin, Viewer
- Main flow: list datasets with source, status, row counts, date range; open detail with sample rows and last import summary.
- Requirements: FR-DATA-4, FR-DATA-6

### UC-04 Upload CSV dataset

- Actor: Admin
- Precondition: CSV files follow the templates
- Main flow: choose "new dataset" or existing; upload products, stores, sales lines, inventory files (any subset, products and stores required for a new dataset); system validates and imports in batches; import summary shows accepted and rejected rows; dataset becomes `READY`.
- Alternatives: header mismatch -> reject file with column diff; referential errors -> rows rejected and listed; too large -> 413 with limit; import crash -> dataset `FAILED` with reason, retry allowed.
- Requirements: FR-DATA-2, FR-DATA-3, FR-DATA-4, NFR-PERF-3, NFR-SEC-6

### UC-05 Select active dataset

- Actors: Admin, Viewer
- Main flow: choose a `READY` dataset; system stores selection for the session; Ask and Reports operate on it.
- Requirements: FR-DATA-5, NFR-SEC-2

### UC-06 Ask a question

- Actors: Admin, Viewer; external: LLM provider
- Precondition: active dataset is `READY`
- Main flow: user types a question; system creates or continues a thread; sends question, history, and tool schemas to the LLM; LLM requests tool calls; system validates arguments, injects `datasetId`, executes tools, records audit rows, returns results to LLM; final narrative streams to the client with tables and chart spec.
- Alternatives: tool argument invalid -> LLM is told and retries once, then user gets an error; question unsupported -> refusal with suggestions; provider timeout -> error message, audit failure row; daily cap hit -> 429 with reset time.
- Postcondition: messages, tool audit, and LLM audit persisted.
- Requirements: FR-CHAT-1..6, NFR-SEC-2..4, NFR-PERF-1..2, NFR-REL-2

### UC-07 Review how an answer was computed

- Actors: Admin, Viewer
- Main flow: expand the "how this was computed" block; see each tool, arguments, row count, duration; open the result table.
- Requirements: FR-CHAT-4, FR-AUDIT-1

### UC-08 Generate weekly report

- Actors: Admin, Viewer; internal: report worker; external: LLM provider
- Main flow: choose dataset and week; system enqueues a job; worker computes KPIs via tools, asks LLM for narrative constrained to those numbers, stores Markdown; status transitions visible.
- Alternatives: same (dataset, week) already `DONE` -> return existing unless "regenerate"; job fails -> `FAILED` with reason, retry button; worker down -> stays `QUEUED`, readiness check reports Redis/worker issue.
- Requirements: FR-REPORT-1..4, NFR-REL-1, NFR-REL-3

### UC-09 View and download reports

- Actors: Admin, Viewer
- Main flow: list reports by dataset and week; open rendered Markdown; download `.md` (PDF if enabled).
- Requirements: FR-REPORT-5, FR-REPORT-6

### UC-10 Browse activity log

- Actor: Admin
- Main flow: filter audit entries by user, dataset, tool, status, date; open entry to see arguments and sanitized error; see daily token and cost totals.
- Requirements: FR-AUDIT-1..4

## Reference questions (used for manual acceptance and later automated evals)

1. "What were our top 10 selling products last month by revenue?"
2. "Which products are declining compared to the previous quarter?"
3. "Show revenue by category for Q2."
4. "Which items have unusually low stock right now?"
5. "How did weekly sales trend over the last 12 weeks for store Downtown?"
6. Unsupported: "Predict next month's sales." (expected: refusal with suggestions)
7. Ambiguous: "How are we doing?" (expected: clarifying question or `salesSummary` for the latest month with the scope stated)
