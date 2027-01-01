// Takes the old "$100 to $200" starting amounts out of three posts. The posts
// live only in Neon, so this is the edit itself, not a copy of it.
//
// Run from blog/ with DATABASE_URL set:
//   node scripts/update-starting-capital-pg.mjs            shows the changes, writes nothing
//   node scripts/update-starting-capital-pg.mjs --apply    writes them, all three posts or none
//
// The old texts are Markdown, so they carry the ** of the bold amounts.
// Every old text must be found exactly once. If one is not, nothing is written
// and the script prints the lines that still name a dollar amount. Safe to run
// twice: a post that already has the new text is skipped.
//
// The new amount is our own advice, so it is never put in Fahad's mouth. What
// stays under his name is only what the published post already says he said.
// Posts are cached (ISR): redeploy the blog afterwards to show the new text.

import { pathToFileURL } from "node:url";

export const EDITS = {
  "gold-short-trade-plan-after-a-failed-liquidity-sweep-mw19cx7x": [
    [
      "Beginner capital: roughly $100 to $200 for the first three months, just to practise execution.",
      "The first three months: just practise execution.",
    ],
    [
      "Fahad said a beginner needs roughly $100 to $200 for the first three months, used only to practise execution.",
      "We suggest $600 (₹50,000) to start. Fahad said the first three months are only for practising execution.",
    ],
  ],
  "bitcoin-support-levels-and-targets-71-849-to-67-000-mwckm7xz": [
    [
      "Fahad suggests starting with about $100 for the first three to four months, then stepping up from $100 to $500, $500 to $1,000, and $1,000 to $1,500 over four to five months.",
      "We suggest $600 (₹50,000) to start. Fahad suggests a small starting amount for the first three to four months, then stepping up in stages over four to five months.",
    ],
    ["About **$100** for the first three to four months", "A small starting amount for the first three to four months"],
    [
      "Then **$100 to $500**, then **$500 to $1,000**, then **$1,000 to $1,500** over four to five months",
      "Then step up in stages over four to five months",
    ],
  ],
  "bitcoin-liquidity-sweep-and-reclaim-strategy-at-79-800-mw435u4u": [
    ["He told a beginner asking about starting with $100:", "He told a beginner:"],
  ],
};

/** Runs `fn` over every string inside a JSON value. */
function mapStrings(value, fn) {
  if (typeof value === "string") return fn(value);
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, fn));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapStrings(item, fn)]));
  }
  return value;
}

/** Applies one post's edits. `problems` is empty when every edit is in place. */
export function editPost(post, edits) {
  let next = { intro: post.intro, sections: post.sections, conclusion: post.conclusion, faq: post.faq };
  let changed = 0;
  const problems = [];
  const count = (text) => {
    let n = 0;
    mapStrings(next, (s) => {
      n += s.split(text).length - 1;
      return s;
    });
    return n;
  };
  for (const [from, to] of edits) {
    const found = count(from);
    if (found === 1) {
      next = mapStrings(next, (s) => s.split(from).join(to));
      changed++;
    } else if (found > 1 || count(to) === 0) {
      problems.push(`found ${found} times: ${from}`);
    }
  }
  const amounts = [];
  mapStrings(next, (s) => {
    amounts.push(...s.split("\n").filter((line) => /\$(100|200|500)\b(?!,\d)/.test(line)));
    return s;
  });
  return { next, changed, problems, amounts };
}

async function main() {
  const apply = process.argv.includes("--apply");
  await import("dotenv/config");
  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query("BEGIN");
    let failed = false;
    for (const [slug, edits] of Object.entries(EDITS)) {
      const { rows } = await client.query(
        'SELECT id, intro, sections, conclusion, faq FROM "Post" WHERE slug = $1 FOR UPDATE',
        [slug],
      );
      if (rows.length !== 1) {
        console.error(`${slug}: post not found`);
        failed = true;
        continue;
      }
      const { next, changed, problems, amounts } = editPost(rows[0], edits);
      console.log(`${slug}: ${changed} of ${edits.length} edits to make`);
      for (const problem of problems) console.error(`  ${problem}`);
      for (const line of amounts) console.log(`  still names an amount: ${line.trim()}`);
      if (problems.length > 0) failed = true;
      if (changed > 0 && problems.length === 0) {
        await client.query(
          'UPDATE "Post" SET intro = $2, sections = $3::jsonb, conclusion = $4, faq = $5::jsonb, "updatedAt" = now() WHERE id = $1',
          [rows[0].id, next.intro, JSON.stringify(next.sections), next.conclusion, next.faq === null ? null : JSON.stringify(next.faq)],
        );
      }
    }
    if (failed || !apply) {
      await client.query("ROLLBACK");
      console.log(failed ? "Nothing written: fix the lines above first." : "Dry run, nothing written. Add --apply to write.");
      if (failed) process.exitCode = 1;
    } else {
      await client.query("COMMIT");
      console.log("Written. Redeploy the blog to show the new text.");
    }
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    await client.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
