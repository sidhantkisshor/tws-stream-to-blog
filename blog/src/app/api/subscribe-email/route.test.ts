import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  queue: [] as (() => unknown)[],
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { emailSubscriber: { findUnique: mocks.findUnique, create: mocks.create, update: mocks.update } },
}));
vi.mock("next/server", async () => ({
  ...(await vi.importActual<typeof import("next/server")>("next/server")),
  after: (task: () => unknown) => {
    mocks.queue.push(task);
  },
}));

import { POST } from "./route";

const fetchMock = vi.fn();
let ip = 0;

/** Each call comes from its own address, so the rate limiter stays out of the way. */
function subscribe(email = " Reader@Example.test ") {
  return POST(
    new NextRequest("https://blog.test/api/subscribe-email", {
      method: "POST",
      headers: { "x-forwarded-for": `203.0.113.${++ip}` },
      body: JSON.stringify({ email }),
    }),
  );
}
const runAfter = async () => {
  for (const task of mocks.queue) await task();
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.queue.length = 0;
  mocks.findUnique.mockResolvedValue(null);
  mocks.create.mockResolvedValue({});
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

describe("POST /api/subscribe-email CRM forward", () => {
  it("answers first, then sends a new subscriber with the key in the header", async () => {
    expect((await subscribe()).status).toBe(201);
    expect(fetchMock).not.toHaveBeenCalled();
    await runAfter();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.twsgurukulx.com/webhook/lead-intake");
    expect(init.headers["X-Webhook-Key"]).toBe("k_test");
    expect(JSON.parse(init.body)).toEqual({ email: "reader@example.test", source: "blog_newsletter" });
  });

  it("does not send someone who already subscribed, or a failed save", async () => {
    mocks.findUnique.mockResolvedValueOnce({ active: true });
    expect((await subscribe()).status).toBe(200);
    mocks.create.mockRejectedValueOnce(new Error("db down"));
    expect((await subscribe()).status).toBe(500);
    await runAfter();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("stays quiet without a key", async () => {
    vi.stubEnv("TWS_LEAD_INTAKE_KEY", "");
    expect((await subscribe()).status).toBe(201);
    await runAfter();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("survives a dead CRM and keeps the address out of the logs", async () => {
    fetchMock.mockRejectedValue(new Error("reader@example.test unreachable"));
    expect((await subscribe()).status).toBe(201);
    await expect(runAfter()).resolves.toBeUndefined();
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("example.test");
  });
});
