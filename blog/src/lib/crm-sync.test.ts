import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { syncSubscriberToCrm } from "./crm-sync";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("TWS_LEAD_INTAKE_KEY", "k_test");
  vi.stubEnv("TWS_LEAD_INTAKE_URL", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("syncSubscriberToCrm", () => {
  it("posts the address with the key in the header", async () => {
    await syncSubscriberToCrm("reader@example.test");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.twsgurukulx.com/webhook/lead-intake");
    expect(init.headers["X-Webhook-Key"]).toBe("k_test");
    expect(JSON.parse(init.body)).toEqual({ email: "reader@example.test", source: "blog_newsletter" });
  });

  it("sends a browser User-Agent, which the webhook does not take for a bot", async () => {
    await syncSubscriberToCrm("reader@example.test");
    const agent = fetchMock.mock.calls[0][1].headers["User-Agent"];
    expect(agent).toMatch(/^Mozilla\/5\.0 \(Windows NT 10\.0; Win64; x64\) .*Chrome\/\d+/);
    expect(agent).not.toMatch(/bot|crawl|spider|headless|node|undici|axios|curl|fetch|http/i);
  });

  it("does nothing without a key", async () => {
    vi.stubEnv("TWS_LEAD_INTAKE_KEY", "");
    await syncSubscriberToCrm("reader@example.test");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never throws, and logs neither the address nor the key", async () => {
    fetchMock.mockRejectedValueOnce(new Error("reader@example.test unreachable"));
    await expect(syncSubscriberToCrm("reader@example.test")).resolves.toBeUndefined();
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).not.toContain("example.test");
    expect(logged).not.toContain("k_test");
  });
});
