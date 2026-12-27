# Analytical tools

Allowlisted, parameterized tools the API and the chat LLM may call. Every tool is scoped to a
`datasetId` from the server context (the model never chooses it). Named period presets resolve
against the dataset's `dateTo`, never against today's date (ADR-0019). Chat tool execution goes
through `AiToolAdapter` → `ToolsService.execute` with `source: "chat"` and writes `ToolCallAudit`.

Debug (ADMIN, non-production): `POST /api/v1/tools/:name/execute` with `{ "args": { ... } }` against
the signed-in user's active READY dataset.

Result shape for every tool:

```json
{
  "columns": [{ "key": "productName", "label": "Product", "type": "string" }],
  "rows": [{ "productName": "House Burger", "netRevenue": 1234.5 }],
  "meta": {
    "period": { "from": "2025-11-01", "to": "2025-11-30" },
    "storeScope": "all",
    "rowCount": 1,
    "truncated": false,
    "durationMs": 12
  }
}
```

Period input is either `{ "from": "YYYY-MM-DD", "to": "YYYY-MM-DD" }` or one of
`last_month`, `last_quarter`, `last_12_weeks`, `ytd`.

## describeDataset

Arguments: none (`{}`).

Returns the dataset name, status, date range, row counts, then one row per store and category
(with ids the other tools accept as `storeIds` / product lookups).

## salesSummary

| Argument | Required | Notes                                 |
| -------- | -------- | ------------------------------------- |
| period   | yes      | Range or preset                       |
| storeIds | no       | UUID array from `describeDataset`     |
| groupBy  | yes      | `day` \| `week` \| `month` \| `store` |

Example args: `{ "period": "last_12_weeks", "storeIds": ["…"], "groupBy": "week" }`.

## topSellers

| Argument | Required | Notes                                        |
| -------- | -------- | -------------------------------------------- |
| period   | yes      | Range or preset                              |
| storeIds | no       | UUID array                                   |
| limit    | no       | Default `TOOL_ROW_LIMIT_DEFAULT`, max capped |
| metric   | no       | `quantity` or `netRevenue` (default)         |

Example args: `{ "period": "last_month", "limit": 10, "metric": "netRevenue" }`.

## revenueByCategory

| Argument | Required | Notes           |
| -------- | -------- | --------------- |
| period   | yes      | Range or preset |
| storeIds | no       | UUID array      |

Example args: `{ "period": { "from": "2025-04-01", "to": "2025-06-30" } }`.

## productTrend

| Argument    | Required | Notes                               |
| ----------- | -------- | ----------------------------------- |
| productId   | one of   | UUID                                |
| productName | one of   | Exact name match (case-insensitive) |
| granularity | yes      | `day` \| `week` \| `month`          |
| period      | yes      | Range or preset                     |

Example args: `{ "productName": "House Burger", "granularity": "week", "period": "last_12_weeks" }`.

## decliningProducts

| Argument         | Required | Notes                                 |
| ---------------- | -------- | ------------------------------------- |
| currentPeriod    | yes      | Range or preset                       |
| comparisonPeriod | yes      | Range or preset                       |
| minBaseline      | yes      | Minimum comparison-period net revenue |
| limit            | no       | Row cap                               |

Example args:

```json
{
  "currentPeriod": "last_quarter",
  "comparisonPeriod": { "from": "2025-04-01", "to": "2025-06-30" },
  "minBaseline": 100,
  "limit": 20
}
```

## lowStock

| Argument     | Required | Notes                                                 |
| ------------ | -------- | ----------------------------------------------------- |
| asOfDate     | no       | Defaults to the latest inventory snapshot date        |
| storeIds     | no       | UUID array                                            |
| threshold    | one of   | Absolute on-hand quantity below this value            |
| reorderLevel | one of   | `true` to compare on-hand to each row's reorder level |

Example args: `{ "reorderLevel": true }`.

## Environment

| Variable                    | Default | Purpose                                        |
| --------------------------- | ------- | ---------------------------------------------- |
| `TOOL_ROW_LIMIT_DEFAULT`    | 50      | Default rows returned when a tool has no limit |
| `TOOL_ROW_LIMIT_MAX`        | 200     | Hard cap on requested limits                   |
| `TOOL_STATEMENT_TIMEOUT_MS` | 5000    | Per-query Postgres `statement_timeout`         |
