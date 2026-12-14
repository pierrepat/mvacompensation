import fs from "fs";
import path from "path";
import matter from "gray-matter";
import type { Locale } from "./i18n";
import type { BaseFrontmatter, ContentFrontmatter } from "./content-types";

const contentDir = path.join(process.cwd(), "content");

export function getContentSlugs(locale: Locale, section: string): string[] {
  const dir = path.join(contentDir, locale, section);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".mdx"))
    .map((f) => f.replace(/\.mdx$/, ""));
}

export function getContentBySlug<T extends BaseFrontmatter = ContentFrontmatter>(
  locale: Locale,
  section: string,
  slug: string
): { meta: T; content: string } {
  const filePath = path.join(contentDir, locale, section, `${slug}.mdx`);
  const raw = fs.readFileSync(filePath, "utf-8");
  const { data, content } = matter(raw);

  return {
    meta: {
      slug,
      locale,
      ...data,
    } as T,
    content,
  };
}

export function getAllContent<T extends BaseFrontmatter = ContentFrontmatter>(
  locale: Locale,
  section: string
): T[] {
  const slugs = getContentSlugs(locale, section);
  return slugs.map((slug) => getContentBySlug<T>(locale, section, slug).meta);
}

/** False when the page's frontmatter sets `noindex: true`. */
export function isIndexable(locale: Locale, section: string, slug: string): boolean {
  const filePath = path.join(contentDir, locale, section, `${slug}.mdx`);
  if (!fs.existsSync(filePath)) return false;
  const { data } = matter(fs.readFileSync(filePath, "utf-8"));
  return data.noindex !== true;
}

/** Slugs that should appear in search: exist and are not noindex. */
export function getIndexableSlugs(locale: Locale, section: string): string[] {
  return getContentSlugs(locale, section).filter((slug) => isIndexable(locale, section, slug));
}
