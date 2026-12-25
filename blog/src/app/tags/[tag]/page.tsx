import Link from "next/link";
import { Shout } from "@/components/Shout";
import { PostRow } from "@/components/PostRow";
import { tagLabel } from "@/lib/display";
import { TelegramCTA } from "@/components/TelegramCTA";
import { getPostsByTag, getAllTags } from "@/lib/posts";
import { notFound } from "next/navigation";
import { tagSlug } from "@/lib/tags";
import { tagPage, topicTag } from "@/lib/page-cache";
import { SITE_URL, SITE_NAME, OG_IMAGE, SITE_OPEN_GRAPH } from "@/lib/site";
import type { Metadata } from "next";

// A publish refreshes this at once (see lib/page-cache.ts). The time limit is
// only a safety net. It is a week, not a day, because there are well over a
// hundred article and topic pages and each expiry can wake the database.
export const revalidate = 604800;

export async function generateStaticParams() {
  // No catch: if the database refuses, the build must fail so the previous
  // deployment, with all its pages, stays live.
  const tags = await getAllTags();
  return tags.map((tag) => ({ tag }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tag: string }>;
}): Promise<Metadata> {
  const { tag: rawTag } = await params;
  const tag = tagSlug(decodeURIComponent(rawTag));
  return {
    title: `#${tag}`,
    description: `Trading insights and analysis tagged with ${tag}`,
    alternates: { canonical: `/tags/${tag}` },
    openGraph: {
      title: `#${tag} | ${SITE_NAME}`,
      description: `Trading insights and analysis tagged with ${tag}`,
      images: [OG_IMAGE],
      ...SITE_OPEN_GRAPH,
    },
  };
}

export default async function TagPage({
  params,
}: {
  params: Promise<{ tag: string }>;
}) {
  const { tag: rawTag } = await params;
  const decoded = decodeURIComponent(rawTag);
  const tag = tagSlug(decoded);
  // Non-canonical spellings never reach here: src/proxy.ts 308s them first.
  await tagPage(topicTag(tag));
  const posts = await getPostsByTag(tag);

  if (posts.length === 0) notFound();

  const baseUrl = SITE_URL;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `Posts tagged #${tag}`,
    description: `Trading insights and analysis tagged with ${tag}`,
    url: `${baseUrl}/tags/${tag}`,
    numberOfItems: posts.length,
    inLanguage: "en",
    itemListElement: posts.map((post, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: `${baseUrl}/posts/${post.slug}`,
      name: post.title,
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <main>
        <header className="px-[var(--gutter)] pb-8 pt-6 md:pb-12 md:pt-10">
          <Shout as="h1" text={tagLabel(tag)} />
          <p className="mt-5 text-xl text-ink">
            {posts.length} {posts.length === 1 ? "post" : "posts"}.{" "}
            <Link href="/posts" className="link-rule">
              All posts
            </Link>
          </p>
        </header>

        <div className="sheet @container">
          {posts.map((post) => (
            <PostRow key={post.id} post={post} />
          ))}

          <section className="mt-14 border-t border-rule pt-12">
            <TelegramCTA />
          </section>
        </div>
      </main>
    </>
  );
}
