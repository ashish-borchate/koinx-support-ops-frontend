import type { PlaybookDocRef, SharedDocRef } from "./catalog";
import { contentFileKey } from "./catalog";
import { parseFrontmatter } from "./parse-frontmatter";

export type LoadedHandbookDoc = {
  slug: string;
  title: string;
  description: string;
  audience: string;
  body: string;
};

const rawByPath = import.meta.glob<string>("../content/**/*.md", {
  query: "?raw",
  import: "default",
  eager: false,
});

export async function loadMarkdownDoc(ref: SharedDocRef | PlaybookDocRef): Promise<LoadedHandbookDoc | null> {
  const key = contentFileKey(ref);
  const loader = rawByPath[key];
  if (!loader) return null;
  const raw = await loader();
  const parsed = parseFrontmatter(raw);
  const data = parsed.data;
  return {
    slug: ref.slug,
    title: data.title ?? ref.title,
    description: data.description ?? ref.description,
    audience: data.audience ?? String(ref.audience),
    body: parsed.content,
  };
}
