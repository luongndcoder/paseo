import { describe, expect, it } from "vitest";
import { formatSubscriptionNotificationBody } from "./notification.js";

function bodyWithMessage(lastAssistantMessage: string): string {
  return formatSubscriptionNotificationBody({
    targetAgentId: "agent-1",
    title: "Builder",
    reason: "finished",
    lastAssistantMessage,
  });
}

describe("formatSubscriptionNotificationBody", () => {
  it("keeps a compact JSON review payload intact past the plain-text limit", () => {
    const payload = JSON.stringify({
      verdict: "pass",
      findings: Array.from({ length: 250 }, (_, index) => ({
        id: index,
        detail: "x".repeat(12),
      })),
    });
    expect(payload.length).toBeGreaterThan(4000);
    expect(payload.length).toBeLessThan(16_000);
    const body = bodyWithMessage(payload);
    expect(body).toContain(payload);
    expect(body).not.toContain("[truncated");
  });

  it("still truncates plain-text responses at the regular limit", () => {
    const body = bodyWithMessage("word ".repeat(1200));
    expect(body).toContain("[truncated");
  });

  it("truncates oversized JSON past the larger JSON limit", () => {
    const payload = JSON.stringify({ detail: "x".repeat(17_000) });
    const body = bodyWithMessage(payload);
    expect(body).toContain("[truncated");
  });
});
