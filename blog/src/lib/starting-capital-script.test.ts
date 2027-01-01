import { describe, expect, it } from "vitest";
import { EDITS, editPost } from "../../scripts/update-starting-capital-pg.mjs";

// The lines as they stood in the live posts on 2027-01-01, Markdown included.
const PUBLISHED: Record<string, { body: string; faq: string }> = {
  "gold-short-trade-plan-after-a-failed-liquidity-sweep-mw19cx7x": {
    body: "- Beginner capital: roughly $100 to $200 for the first three months, just to practise execution.\n- Accounts deploying $200,000 to $300,000 per trade.",
    faq: "Fahad said a beginner needs roughly $100 to $200 for the first three months, used only to practise execution. He also put learning time at one to two hours a day.",
  },
  "bitcoin-support-levels-and-targets-71-849-to-67-000-mwckm7xz": {
    body: "- About **$100** for the first three to four months\n- Then **$100 to $500**, then **$500 to $1,000**, then **$1,000 to $1,500** over four to five months",
    faq: "Fahad suggests starting with about $100 for the first three to four months, then stepping up from $100 to $500, $500 to $1,000, and $1,000 to $1,500 over four to five months. He also warns against quitting a job.",
  },
  "bitcoin-liquidity-sweep-and-reclaim-strategy-at-79-800-mw435u4u": {
    body: "He told a beginner asking about starting with $100: 'Mindset is 99% of your trading.'",
    faq: "No amount here.",
  },
};

describe("update-starting-capital-pg", () => {
  it.each(Object.entries(EDITS))("matches every line of %s once, and is safe to run twice", (slug, edits) => {
    const { body, faq } = PUBLISHED[slug];
    const post = { intro: "", sections: [{ body }], conclusion: "", faq: [{ question: "q", answer: faq }] };
    const first = editPost(post, edits);
    expect(first.problems).toEqual([]);
    expect(first.changed).toBe(edits.length);
    expect(first.amounts).toEqual([]);
    expect(editPost(first.next, edits)).toMatchObject({ changed: 0, problems: [] });
  });
});
