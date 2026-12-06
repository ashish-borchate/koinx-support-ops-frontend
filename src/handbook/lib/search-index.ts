import { DISCOVER_CHAPTERS, ROLE_HANDBOOKS, WORKFLOW_DEFS } from "./learning-catalog";
import { loadRoleDoc, loadWorkflowDoc } from "./load-learning-content";
import type { PlaybookRoleKey } from "./roles";
import { PLAYBOOK_ROLE_LABELS } from "./roles";
import { stripMarkdown } from "./search-utils";
import { canViewPlaybookRole } from "./visibility";

export { stripMarkdown } from "./search-utils";

export type SearchResultKind = "discover" | "role" | "workflow";

export type SearchResult = {
  id: string;
  kind: SearchResultKind;
  title: string;
  description: string;
  href: string;
  excerpt: string;
  roles?: string;
};

function excerptAround(haystack: string, needle: string, radius = 80): string {
  const lower = haystack.toLowerCase();
  const idx = lower.indexOf(needle.toLowerCase());
  if (idx === -1) return haystack.slice(0, radius * 2) + (haystack.length > radius * 2 ? "…" : "");
  const start = Math.max(0, idx - radius);
  const end = Math.min(haystack.length, idx + needle.length + radius);
  return (start > 0 ? "…" : "") + haystack.slice(start, end).trim() + (end < haystack.length ? "…" : "");
}

let cachedIndex: SearchResult[] | null = null;
let indexBuildPromise: Promise<SearchResult[]> | null = null;

function discoverCatalogItems(): SearchResult[] {
  return DISCOVER_CHAPTERS.map((ch) => ({
    id: `discover:${ch.slug}`,
    kind: "discover" as const,
    title: ch.title,
    description: ch.description,
    href: `/handbook/discover/${ch.slug}`,
    excerpt: ch.description,
  }));
}

/** Loads guide markdown on demand (parallel dynamic imports), then caches for subsequent searches. */
export async function ensureHandbookSearchIndex(): Promise<SearchResult[]> {
  if (cachedIndex) return cachedIndex;
  if (!indexBuildPromise) {
    indexBuildPromise = (async () => {
      const items: SearchResult[] = [...discoverCatalogItems()];

      const roleItems = await Promise.all(
        ROLE_HANDBOOKS.map(async (rh) => {
          const doc = await loadRoleDoc(rh.roleKey);
          const plain = doc ? stripMarkdown(doc.body) : rh.description;
          return {
            id: `role:${rh.roleKey}`,
            kind: "role" as const,
            title: `${rh.title} responsibilities`,
            description: rh.description,
            href: `/handbook/role/${rh.slug}`,
            excerpt: plain.slice(0, 160) + (plain.length > 160 ? "…" : ""),
            roles: PLAYBOOK_ROLE_LABELS[rh.roleKey],
          };
        }),
      );
      items.push(...roleItems);

      const workflowItems = await Promise.all(
        WORKFLOW_DEFS.map(async (w) => {
          const doc = await loadWorkflowDoc(w.slug);
          const plain = doc ? stripMarkdown(doc.body) : w.description;
          return {
            id: `workflow:${w.slug}`,
            kind: "workflow" as const,
            title: w.title,
            description: w.description,
            href: `/handbook/workflows/${w.slug}`,
            excerpt: plain.slice(0, 160) + (plain.length > 160 ? "…" : ""),
            roles: w.roles === "all" ? "All roles" : w.roles.map((r) => PLAYBOOK_ROLE_LABELS[r]).join(", "),
          };
        }),
      );
      items.push(...workflowItems);

      cachedIndex = items;
      return items;
    })().catch((err) => {
      indexBuildPromise = null;
      throw err;
    });
  }
  return indexBuildPromise;
}

/** Sync catalog-only index (discover titles); used if async index is not ready. */
export function buildHandbookSearchIndex(): SearchResult[] {
  if (cachedIndex) return cachedIndex;
  return discoverCatalogItems();
}

function filterIndexForAudience(
  index: SearchResult[],
  audienceRole: PlaybookRoleKey | null,
  viewerRole: PlaybookRoleKey | null,
) {
  return index.filter((item) => {
    if (!audienceRole || !viewerRole) return item.kind === "discover";
    if (item.kind === "role") {
      const roleKey = ROLE_HANDBOOKS.find((r) => item.href.endsWith(`/${r.slug}`))?.roleKey;
      return roleKey ? canViewPlaybookRole(viewerRole, roleKey) : false;
    }
    if (item.kind === "workflow") {
      const slug = item.href.split("/").pop() || "";
      return WORKFLOW_DEFS.some((w) => w.slug === slug);
    }
    return true;
  });
}

function scoreSearchResults(
  index: SearchResult[],
  query: string,
  limit: number,
): SearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);

  const scored = index
    .map((item) => {
      const blob = `${item.title} ${item.description} ${item.excerpt}`.toLowerCase();
      let score = 0;
      for (const t of tokens) {
        if (item.title.toLowerCase().includes(t)) score += 8;
        if (item.description.toLowerCase().includes(t)) score += 4;
        if (blob.includes(t)) score += 2;
      }
      if (!score) return null;
      return {
        item,
        score,
        excerpt: tokens.length ? excerptAround(item.excerpt, tokens[0]) : item.excerpt,
      };
    })
    .filter((x): x is { item: SearchResult; score: number; excerpt: string } => Boolean(x));

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(({ item, excerpt }) => ({ ...item, excerpt }));
}

export async function searchHandbookAsync(
  query: string,
  audienceRole: PlaybookRoleKey | null,
  viewerRole: PlaybookRoleKey | null,
  limit = 40,
): Promise<SearchResult[]> {
  const index = await ensureHandbookSearchIndex();
  const visible = filterIndexForAudience(index, audienceRole, viewerRole);
  return scoreSearchResults(visible, query, limit);
}

/** @deprecated Prefer searchHandbookAsync for full-text guide search. */
export function searchHandbook(
  query: string,
  audienceRole: PlaybookRoleKey | null,
  viewerRole: PlaybookRoleKey | null,
  limit = 40,
): SearchResult[] {
  const visible = filterIndexForAudience(buildHandbookSearchIndex(), audienceRole, viewerRole);
  return scoreSearchResults(visible, query, limit);
}

export function resetSearchIndexCache() {
  cachedIndex = null;
  indexBuildPromise = null;
}