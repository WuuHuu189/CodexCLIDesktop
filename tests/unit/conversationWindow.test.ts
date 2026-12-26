import { describe, expect, it } from "vitest";
import {
  CONVERSATION_TURN_STEP,
  INITIAL_CONVERSATION_TURNS,
  conversationTurnWindow,
  loadMoreConversationTurns,
} from "../../src/lib/conversationWindow";

describe("conversation turn window", () => {
  it("renders all turns when history is short", () => {
    expect(
      conversationTurnWindow(8, INITIAL_CONVERSATION_TURNS),
    ).toEqual({
      startIndex: 0,
      visibleCount: 8,
      hiddenCount: 0,
    });
  });

  it("limits long history to the most recent turns", () => {
    const window = conversationTurnWindow(120, INITIAL_CONVERSATION_TURNS);
    expect(window.startIndex).toBe(90);
    expect(window.visibleCount).toBe(30);
    expect(window.hiddenCount).toBe(90);
  });

  it("loads older turns in bounded steps", () => {
    expect(loadMoreConversationTurns(30, 120)).toBe(
      30 + CONVERSATION_TURN_STEP,
    );
    expect(loadMoreConversationTurns(110, 120)).toBe(120);
  });
});
