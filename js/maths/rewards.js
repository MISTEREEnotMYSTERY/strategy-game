// Minutes taken off a timer for a correct 1st, 2nd or 3rd attempt.
export const DEFAULT_TIERS = [30, 15, 5];
// Remembers which questions have paid out. The game must repeat this check on the server.
export function createRewardLedger(tiers = DEFAULT_TIERS) {
  const paid = new Set();
  return {
    grant(questionId, attempt) {
      if (paid.has(questionId)) return 0;
      paid.add(questionId);
      return tiers[attempt - 1] ?? 0;
    }
  };
}
