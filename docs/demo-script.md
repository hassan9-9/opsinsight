# OpsInsight demo script

A five-minute walkthrough of the hosted demo. That host is offline until the next deployment.
The same steps work
locally at `http://localhost:3000`.

## Before the demo

1. **Services scaled up.** The api and worker ECS services each run one task:

   ```bash
   aws ecs describe-services --region ap-south-1 --cluster opsinsight-demo \
     --services opsinsight-demo-api opsinsight-demo-worker \
     --query 'services[].[serviceName,desiredCount,runningCount]' --output table
   ```

   If either is `0`, set it to `1` with `aws ecs update-service ... --desired-count 1` and wait a
   couple of minutes.

2. **Readiness green.** `curl -s https://api.opsier.com/api/v1/health/ready` returns
   `"status":"ready"`.
3. **Warm-up request.** Sign in and ask one question. Neon scales to zero when idle, so the first
   request is slower.
4. **Daily AI cap not exhausted.** Each account can send a limited number of chat messages per UTC
   day (`ai_daily_request_cap`, default 50). Check **Activity > Usage** or use your own account.
5. **Keep a fallback ready.** Have one earlier thread with a good answer and one `DONE` report on
   the account you present with.

## Walkthrough

| Time | Step          | What to do and say                                                                                                                                                                                                                                               |
| ---- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:00 | Sign in       | Open the site and sign in. Use an ADMIN account if you want to show Activity at the end.                                                                                                                                                                         |
| 0:20 | Demo dataset  | Select **Demo Restaurant Group** in the header. Open **Data** and the dataset: a year of generated sales for four stores, with row counts, date range, and sample rows.                                                                                          |
| 1:00 | Question 1    | Open **Ask**, click **New thread**, and ask "What were our top 10 selling products last month by revenue?" Point out that the table and chart come from the tool result. Expand **How this was computed** to show the tool, its arguments, and timing.           |
| 2:00 | Question 2    | Ask "Which items have unusually low stock right now?" Show that a different tool ran and the answer stays within the dataset.                                                                                                                                    |
| 2:45 | Refusal       | Ask "Predict next month's sales." The assistant declines and suggests questions it can answer. The label **Not answerable from this dataset** appears while the answer streams. After a reload it stays only when the stored text matches the refusal heuristic. |
| 3:15 | Weekly report | Open **Reports**, click **Generate report**, and pick a Monday in 2025 that has no report yet. Watch the status move to `DONE`, open the report, and click **Download** for the Markdown.                                                                        |
| 4:15 | Activity      | As ADMIN, open **Activity**. Filter **Tool calls** by your user and expand a row to see its arguments, then show **Model calls** and **Usage** for tokens and estimated cost.                                                                                    |

If a report already exists for the chosen week, the existing one is returned. Leave
**Regenerate existing DONE report for this week** unchecked unless you want to replace it.

## Shared VIEWER account

The public VIEWER login in the [README](../README.md) is one account shared by every visitor.
Visitors see each other's Ask threads and share one daily AI cap. Reports are shared by all users.
A VIEWER cannot upload data, manage users, or open Activity.

## If the AI provider is down

- Open the earlier thread you kept. Stored answers, tables, and charts render without the model.
- Open an existing `DONE` report. A new report fails while the provider is down in production.
- Show **Data** and **Activity**, which do not call the model.
- Walk through the screenshots: [Home](screenshots/home.png), [Ask table](screenshots/ask.png), [Ask chart](screenshots/ask-chart.png), [refusal](screenshots/refusal.png), [report](screenshots/report.png), [Activity](screenshots/activity.png), and the [v1.0.0 pipeline](screenshots/pipeline.png).

## Interview notes

- **Tools-only AI.** The model never gets database access. It can only call seven allowlisted tools
  whose arguments are validated with Zod. The server injects the dataset, every query is
  parameterized and capped, and every call is audited. Tables and charts render from tool output,
  so the model cannot invent those numbers. See [`tools.md`](tools.md).
- **Postgres.** Application tables and analytics tables live in separate schemas (`app` and
  `sandbox`). Composite indexes start with `datasetId`, and each tool query has a statement timeout.
- **NestJS.** One module per area, thin controllers, services with the logic, global guards that
  deny by default, and one API envelope. The same codebase runs as the HTTP API and as the BullMQ
  worker.
- **ECS, Terraform, and Vercel.** Terraform defines the AWS stack. GitLab CI builds and scans one
  image, and a release tag deploys the API to ECS Fargate and the web app to Vercel. AWS access uses
  short-lived OIDC credentials. See [`deployment.md`](deployment.md).
- **How it differs from EIH.** The Enterprise Integration Hub connects to live SQL Server data.
  OpsInsight is the question layer on top of a loaded dataset. They share no database, and
  OpsInsight runs without EIH.
