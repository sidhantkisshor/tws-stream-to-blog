import { prisma } from "@/lib/prisma";
import { LISTS_TAG, tagPage } from "@/lib/page-cache";
import { SITE_URL, SITE_NAME } from "@/lib/site";
import { TWS_FAMILY_PROPERTIES, TWS_ORGANIZATION } from "@/lib/family";

// A publish refreshes this at once (see lib/page-cache.ts). The time limit is
// only a safety net, and each expiry can wake the database.
export const revalidate = 86400;

// Every site a reader or an AI crawler can reach from the family strip, plus the
// short link host, in registry order. Roles come from the registry as written.
const FAMILY_LINES = TWS_FAMILY_PROPERTIES.filter((p) => p.strip || p.key === "shortlinks").map(
  (p) => `- ${p.label} (${p.url}): ${p.role}`,
);

export async function GET() {
  const baseUrl = SITE_URL;

  await tagPage(LISTS_TAG);
  const posts = await prisma.post.findMany({
    orderBy: { publishedAt: "desc" },
    select: { title: true, slug: true, seoDesc: true, publishedAt: true },
  });

  const lines = [
    `# ${SITE_NAME}`,
    "",
    "> Live stream trading analysis and market insights from Trading With Sidhant Team",
    "",
    "This site publishes automated blog recaps of live trading streams covering Nifty, BankNifty, and options setups.",
    "",
    `## Docs`,
    "",
    `- [About](${baseUrl}/about): About ${SITE_NAME} and the team behind it`,
    `- [Full content for LLMs](${baseUrl}/llms-full.txt): Complete text of all posts`,
    "",
    `## ${TWS_ORGANIZATION.name} family`,
    "",
    ...FAMILY_LINES,
    "",
    "## Blog Posts",
    "",
    ...posts.map(
      (p) => `- [${p.title}](${baseUrl}/posts/${p.slug}): ${p.seoDesc}`
    ),
  ];

  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
