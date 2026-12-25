import { unstable_cache } from "next/cache";
import { tagSlug, uniqueTagSlugs } from "./tags";

/**
 * Every cached page and file carries a cache tag naming the content it shows,
 * so publishing can mark exactly the affected ones as out of date.
 *
 * Tags, not `revalidatePath`: that one deletes the cached copy, so if the
 * database refuses the next read, the visitor gets an error page. A tag marked
 * with the "max" profile keeps the old copy in service until a new one has been
 * rendered successfully.
 */

/** Home, archive, feed, llms files and sitemap: anything listing all posts. */
export const LISTS_TAG = "posts";
export const postTag = (slug: string) => `post:${slug}`;
export const topicTag = (tag: string) => `topic:${tagSlug(tag)}`;

/**
 * Attaches a cache tag to the page or file being rendered. A page inherits the
 * tags of every cached read it makes, so this makes one that touches nothing.
 * The database reads themselves stay uncached on purpose: when they throw, the
 * whole render fails and Next.js keeps the last good copy, whereas a cached
 * read would hand back old data and store it as if it were new.
 */
export async function tagPage(tag: string): Promise<void> {
  await unstable_cache(async () => true, ["page-tag", tag], { tags: [tag], revalidate: false })();
}

/**
 * Lowers the lifetime of the page being rendered to one hour. For a page that
 * is complete except for something that failed to load and may work next time.
 */
export async function retryPageSoon(): Promise<void> {
  await unstable_cache(async () => true, ["retry-page-soon"], { revalidate: 3600 })();
}

export interface PublishedPost {
  slug: string;
  /** Current tags plus, for an edited post, the ones it had before. */
  tags: string[];
  /** The posts before and after it, whose previous/next links name it. */
  neighbours: string[];
}

/** The cache tags to mark, and the paths carrying them, after a publish. */
export function affectedByPublish({ slug, tags, neighbours }: PublishedPost) {
  const topics = uniqueTagSlugs(tags);
  const slugs = [slug, ...neighbours];
  return {
    cacheTags: [LISTS_TAG, ...slugs.map(postTag), ...topics.map(topicTag)],
    paths: [
      "/",
      "/posts",
      "/feed.xml",
      "/llms.txt",
      "/llms-full.txt",
      "/sitemap.xml",
      ...slugs.map((s) => `/posts/${s}`),
      `/posts/${slug}/opengraph-image`,
      ...topics.map((t) => `/tags/${t}`),
    ],
  };
}

const WARM_DELAY_MS = 1000;
const WARM_BATCH = 4;

/**
 * Visits each path once so it is rebuilt now, while the database is awake from
 * the publish, instead of waking it again for each page's next visitor. The
 * delay lets the tag update reach every region first. A failed visit is
 * harmless: the page stays marked and its next visitor triggers the rebuild.
 */
export async function warmPaths(origin: string, paths: string[]): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, WARM_DELAY_MS));
  for (let i = 0; i < paths.length; i += WARM_BATCH) {
    await Promise.allSettled(
      paths.slice(i, i + WARM_BATCH).map(async (path) => {
        const res = await fetch(new URL(path, origin), {
          cache: "no-store",
          signal: AbortSignal.timeout(20_000),
        });
        await res.arrayBuffer();
      }),
    );
  }
}
