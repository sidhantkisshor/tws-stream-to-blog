"use client";

import type { CourseCta } from "@/lib/course-cta";
import { trackFamilyLinkClick } from "@/lib/family";

/**
 * The one course link inside a post, already matched to its topic by
 * resolvePostCourseCta. A client component only for the click report. No
 * noreferrer: the storefront is our own site and needs to see the visit came
 * from the blog.
 */
export function PostCourseCta({ cta }: { cta: CourseCta }) {
  return (
    <aside className="border-y border-rule py-4 text-[1.0625rem] text-body">
      {cta.text}{" "}
      <a
        href={cta.href}
        target="_blank"
        rel="noopener"
        onClick={() => trackFamilyLinkClick(cta.href, `post_course_${cta.key}`, "blog")}
        className="link-rule font-medium text-ink"
      >
        {cta.linkLabel}
      </a>
    </aside>
  );
}
