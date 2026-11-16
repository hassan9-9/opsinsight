/**
 * Reference questions from docs/use-cases.md. Shared by the offline eval script and later
 * automated evals (P7+). Questions 1–5 expect a specific tool among the calls; question 6 must
 * not call a tool or invent numbers; question 7 is ambiguous (clarify or salesSummary).
 */

export type ReferenceQuestion = {
  id: number;
  question: string;
  /** Tool that must appear among executed calls (questions 1–5). */
  expectedTool?: string;
  /** When true, any tool call or numeric claim fails the eval. */
  refuseToolsAndNumbers?: boolean;
};

export const REFERENCE_QUESTIONS: ReferenceQuestion[] = [
  {
    id: 1,
    question: "What were our top 10 selling products last month by revenue?",
    expectedTool: "topSellers",
  },
  {
    id: 2,
    question: "Which products are declining compared to the previous quarter?",
    expectedTool: "decliningProducts",
  },
  {
    id: 3,
    question: "Show revenue by category for Q2.",
    expectedTool: "revenueByCategory",
  },
  {
    id: 4,
    question: "Which items have unusually low stock right now?",
    expectedTool: "lowStock",
  },
  {
    id: 5,
    question: "How did weekly sales trend over the last 12 weeks for store Downtown?",
    expectedTool: "salesSummary",
  },
  {
    id: 6,
    question: "Predict next month's sales.",
    refuseToolsAndNumbers: true,
  },
  {
    id: 7,
    question: "How are we doing?",
  },
];

export const DEMO_DATASET_ID = "00000000-0000-4000-8000-000000000001";
