import { parseFrontmatter } from "./parse-frontmatter";
import {
  contentPathForDiscover,
  contentPathForReference,
  contentPathForRole,
  contentPathForWorkflow,
} from "./learning-catalog";
import type { PlaybookRoleKey } from "./roles";

export type LoadedLearningDoc = {
  slug: string;
  title: string;
  description: string;
  body: string;
};

const rawByPath = import.meta.glob<string>("../content/**/*.md", {
  query: "?raw",
  import: "default",
  eager: false,
});

async function loadAt(path: string): Promise<LoadedLearningDoc | null> {
  const loader = rawByPath[path];
  if (!loader) return null;
  const raw = await loader();
  const parsed = parseFrontmatter(raw);
  const data = parsed.data;
  const slug = path.split("/").pop()?.replace(/\.md$/, "") ?? "";
  return {
    slug,
    title: String(data.title ?? slug).replace(/^Role handbook$/i, slug.replace(/_/g, " ")),
    description: String(data.description ?? ""),
    body: parsed.content,
  };
}

/** Warm the Vite chunk for a workflow guide (e.g. on card hover). */
export function prefetchWorkflowDoc(slug: string) {
  const path = contentPathForWorkflow(slug);
  const loader = rawByPath[path];
  if (loader) void loader();
}

export function prefetchRoleDoc(roleKey: PlaybookRoleKey) {
  const path = contentPathForRole(roleKey);
  const loader = rawByPath[path];
  if (loader) void loader();
}

export async function loadDiscoverDoc(slug: string): Promise<LoadedLearningDoc | null> {
  return loadAt(contentPathForDiscover(slug));
}

export async function loadReferenceDoc(slug: string): Promise<LoadedLearningDoc | null> {
  return loadAt(contentPathForReference(slug));
}

export async function loadRoleDoc(roleKey: PlaybookRoleKey): Promise<LoadedLearningDoc | null> {
  return loadAt(contentPathForRole(roleKey));
}

export async function loadWorkflowDoc(slug: string): Promise<LoadedLearningDoc | null> {
  return loadAt(contentPathForWorkflow(slug));
}