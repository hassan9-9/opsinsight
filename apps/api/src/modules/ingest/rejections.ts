/** First 100 rejected rows are stored on the import run. Later rejects are counted only. */
export const REJECTION_SAMPLE_CAP = 100;

export type RejectionSample = {
  row: number;
  reason: string;
};

export function recordRejection(
  state: { rejected: number; samples: RejectionSample[] },
  sample: RejectionSample,
): void {
  state.rejected += 1;
  if (state.samples.length < REJECTION_SAMPLE_CAP) {
    state.samples.push(sample);
  }
}
