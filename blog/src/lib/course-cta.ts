import { familyHref } from "@/lib/family";

/**
 * Which course a post points to. A post about footprint charts links to the
 * footprint course, a Bitcoin post to the crypto course, and a post that fits
 * none of them to the quiz, which picks a course with the reader.
 */

export type CourseCtaKey = "crypto" | "footprint" | "playbook" | "essentials" | "quiz";

export interface CourseCta {
  key: CourseCtaKey;
  href: string;
  /** The sentence before the link. */
  text: string;
  linkLabel: string;
}

const STOREFRONT = "https://twsgurukulx.com";

const COURSES: Record<CourseCtaKey, { path: string; text: string; linkLabel: string }> = {
  crypto: {
    path: "/crypto",
    text: "Want a fixed routine for trading crypto in the evening?",
    linkLabel: "See Crypto Mastery",
  },
  footprint: {
    path: "/footprint",
    text: "Want to read order flow on a footprint chart yourself?",
    linkLabel: "See Footprint Mastery",
  },
  playbook: {
    path: "/playbook",
    text: "Want to write your own trading rules and risk numbers?",
    linkLabel: "See The Playbook",
  },
  essentials: {
    path: "/essentials",
    text: "New to the market and want to start with the basics?",
    linkLabel: "See Stock Market Essentials",
  },
  quiz: {
    path: "/quiz",
    text: "Not sure which course fits you?",
    linkLabel: "Take the 2-minute quiz",
  },
};

/**
 * Checked in this order. "Delta" on its own is left out on purpose: on this
 * blog it is usually the order flow number, so only the exchange counts.
 */
const TOPICS: ReadonlyArray<readonly [CourseCtaKey, RegExp]> = [
  [
    "crypto",
    /\b(crypto(currency|currencies)?|bitcoin|btc(usdt?)?|ethereum|eth(usdt?)?|altcoins?|solana|xrp|dogecoin|binance|coinswitch|delta exchange)\b/,
  ],
  [
    "footprint",
    /\b(order ?flow|footprints?|(volume|market) profile|tpo|absorption|(bank )?nifty futures?)\b/,
  ],
  [
    "playbook",
    /\b(disciplined?|psychology|revenge|risk management|rule ?books?|journal(s|ing)?|overtrading)\b/,
  ],
  ["essentials", /\b(basics|beginners?|candlesticks?|stock market 101)\b/],
];

/** "Risk-Management" and "risk_management" both read as "risk management". */
function plain(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function topicOf(text: string): CourseCtaKey | null {
  return TOPICS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}

/**
 * The title decides first, then the tags, then the search keywords: a post
 * called "Master Footprint Trading" is about footprints even when one of its
 * tags is "crypto".
 */
export function resolvePostCourseCta(post: {
  title: string;
  tags?: readonly string[];
  keywords?: readonly string[];
}): CourseCta {
  // Joined with a pipe, which plain() never emits, so a phrase cannot match across two tags.
  const list = (values: readonly string[] = []) => values.map(plain).join("|");
  const key = topicOf(plain(post.title)) ?? topicOf(list(post.tags)) ?? topicOf(list(post.keywords)) ?? "quiz";
  const { path, text, linkLabel } = COURSES[key];
  return { key, href: familyHref(`${STOREFRONT}${path}`, "blog", "post_course_cta"), text, linkLabel };
}
