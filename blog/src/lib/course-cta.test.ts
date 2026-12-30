import { describe, expect, it } from "vitest";
import { resolvePostCourseCta, type CourseCtaKey } from "./course-cta";

const key = (title: string, tags: string[] = [], keywords: string[] = []) =>
  resolvePostCourseCta({ title, tags, keywords }).key;

describe("resolvePostCourseCta", () => {
  it.each<[string, CourseCtaKey]>([
    ["Bitcoin support levels and targets", "crypto"],
    ["BTC at 79,800: sweep and reclaim", "crypto"],
    ["Why ETH lagged this week", "crypto"],
    ["Three altcoins on my list", "crypto"],
    ["How fees work on Delta Exchange", "crypto"],
    ["Placing a stop on CoinSwitch", "crypto"],
    ["Master Footprint Trading: The Order Flow Edge", "footprint"],
    ["Reading a volume profile", "footprint"],
    ["What TPO charts show", "footprint"],
    ["Absorption at the day low", "footprint"],
    ["Bank Nifty futures into expiry", "footprint"],
    ["Trading psychology after three losses", "playbook"],
    ["How to stop revenge trading", "playbook"],
    ["Risk-management for small accounts", "playbook"],
    ["Write a rulebook you will follow", "playbook"],
    ["What to put in a trading journal", "playbook"],
    ["Candlestick patterns explained", "essentials"],
    ["Stock market 101", "essentials"],
    ["A beginner's first month", "essentials"],
    ["Gold short trade plan", "quiz"],
  ])("%s goes to %s", (title, expected) => {
    expect(key(title)).toBe(expected);
  });

  it("lets the title win over the tags, and the tags over the keywords", () => {
    expect(key("Master Footprint Trading", ["crypto"])).toBe("footprint");
    expect(key("Gold trade plan", ["Order-Flow"], ["bitcoin"])).toBe("footprint");
    expect(key("Gold trade plan", ["gold"], ["risk management"])).toBe("playbook");
  });

  it("matches whole words only, and never across two tags", () => {
    expect(key("Trading together in Ethiopia")).toBe("quiz");
    expect(key("Delta explained")).toBe("quiz");
    expect(key("Gold", ["order", "flow"])).toBe("quiz");
  });

  it("survives a post with no tags or keywords", () => {
    expect(resolvePostCourseCta({ title: "" }).key).toBe("quiz");
  });

  it("links to the storefront with no UTMs, in plain copy", () => {
    const seen = ["bitcoin", "footprint", "journal", "basics", "gold"].map((title) => resolvePostCourseCta({ title }));
    expect(seen.map((cta) => cta.href)).toEqual([
      "https://twsgurukulx.com/crypto",
      "https://twsgurukulx.com/footprint",
      "https://twsgurukulx.com/playbook",
      "https://twsgurukulx.com/essentials",
      "https://twsgurukulx.com/quiz",
    ]);
    for (const cta of seen) expect(`${cta.text} ${cta.linkLabel}`).not.toMatch(/[!\u2013\u2014]/);
  });
});
