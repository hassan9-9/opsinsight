/** USD cost estimate from per-million-token prices. */
export function estimateCostUsd(
  promptTokens: number,
  completionTokens: number,
  inputPerMTok: number,
  outputPerMTok: number,
): number {
  const prompt = (Math.max(0, promptTokens) / 1_000_000) * inputPerMTok;
  const completion = (Math.max(0, completionTokens) / 1_000_000) * outputPerMTok;
  return Number((prompt + completion).toFixed(6));
}
