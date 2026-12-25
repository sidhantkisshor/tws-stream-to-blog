import { afterEach, describe, expect, it, vi } from "vitest";

const unstableCache = vi.hoisted(() => vi.fn((read: () => Promise<unknown>) => read));
vi.mock("next/cache", () => ({ unstable_cache: unstableCache }));

import { affectedByPublish, LISTS_TAG, postTag, topicTag } from "./page-cache";
import { getTape } from "./tape";

/** The real cache behaviour is covered by `npm run test:e2e`, against a real build. */
describe("affectedByPublish", () => {
  const { cacheTags, paths } = affectedByPublish({
    slug: "new",
    tags: ["Order Flow", "order-flow", "Bitcoin"],
    neighbours: ["before"],
  });

  it("covers every page and file that shows the article", () => {
    expect(paths).toEqual([
      "/",
      "/posts",
      "/feed.xml",
      "/llms.txt",
      "/llms-full.txt",
      "/sitemap.xml",
      "/posts/new",
      "/posts/before",
      "/posts/new/opengraph-image",
      "/tags/bitcoin",
      "/tags/order-flow",
    ]);
  });

  it("marks the matching cache tags, one per topic however it is spelled", () => {
    expect(cacheTags).toEqual([
      LISTS_TAG,
      postTag("new"),
      postTag("before"),
      topicTag("Bitcoin"),
      topicTag("order-flow"),
    ]);
  });
});

describe("a chart that fails to load", () => {
  const sections = [
    { chartRef: "https://pub-51d4279cb27a40238df5b851ddc02ffa.r2.dev/a-chart-1.html" },
  ];
  afterEach(() => {
    vi.unstubAllGlobals();
    unstableCache.mockClear();
  });
  const oneHour = expect.objectContaining({ revalidate: 3600 });

  it("keeps the page for an hour only, so the chart comes back", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("timeout")));
    expect(await getTape(sections)).toBeNull();
    expect(unstableCache).toHaveBeenCalledWith(expect.anything(), expect.anything(), oneHour);
  });

  it("keeps the page for its full time when the chart does not exist", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 404 })));
    expect(await getTape(sections)).toBeNull();
    expect(unstableCache).not.toHaveBeenCalled();
  });
});
