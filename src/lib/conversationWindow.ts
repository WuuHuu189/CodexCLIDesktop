export const INITIAL_CONVERSATION_TURNS = 30;
export const CONVERSATION_TURN_STEP = 20;

export function conversationTurnWindow(
  totalTurns: number,
  requestedVisible: number,
): {
  startIndex: number;
  visibleCount: number;
  hiddenCount: number;
} {
  const safeTotal = Math.max(0, Math.floor(totalTurns));
  const visibleCount = Math.min(
    safeTotal,
    Math.max(1, Math.floor(requestedVisible)),
  );
  return {
    startIndex: safeTotal - visibleCount,
    visibleCount,
    hiddenCount: safeTotal - visibleCount,
  };
}

export function loadMoreConversationTurns(
  currentVisible: number,
  totalTurns: number,
): number {
  return Math.min(
    Math.max(0, totalTurns),
    Math.max(1, currentVisible) + CONVERSATION_TURN_STEP,
  );
}
