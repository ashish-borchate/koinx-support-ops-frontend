import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type MindmapNode = { id?: string; label: string; children?: MindmapNode[] };

const NODE_W = 168;
const NODE_H = 36;
const X_GAP = 72;
const Y_GAP = 10;
const MIN_Y_GAP = 6;

const DEPTH_STYLES = [
  "bg-violet-500/15 text-violet-900 border-violet-400/40 dark:bg-violet-500/20 dark:text-violet-100",
  "bg-sky-500/15 text-sky-900 border-sky-400/40 dark:bg-sky-500/20 dark:text-sky-100",
  "bg-emerald-500/15 text-emerald-900 border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-100",
  "bg-amber-500/15 text-amber-900 border-amber-400/40 dark:bg-amber-500/20 dark:text-amber-100",
  "bg-rose-500/15 text-rose-900 border-rose-400/40 dark:bg-rose-500/20 dark:text-rose-100",
  "bg-cyan-500/15 text-cyan-900 border-cyan-400/40 dark:bg-cyan-500/20 dark:text-cyan-100",
];

function normalizeTree(raw: string): MindmapNode | null {
  try {
    const parsed = JSON.parse(raw) as MindmapNode;
    if (!parsed?.label) return null;
    return parsed;
  } catch {
    return null;
  }
}

function collectIds(node: MindmapNode, prefix = "n"): MindmapNode {
  const id = node.id || `${prefix}-${node.label.slice(0, 24).replace(/\s+/g, "-")}`;
  return {
    ...node,
    id,
    children: node.children?.map((c, i) => collectIds(c, `${id}-${i}`)),
  };
}

function allExpandableIds(node: MindmapNode, set = new Set<string>()) {
  if (node.children?.length) {
    set.add(node.id!);
    for (const c of node.children) allExpandableIds(c, set);
  }
  return set;
}

function descendantsExpandedCollapse(expanded: Set<string>, id: string, node: MindmapNode) {
  const next = new Set(expanded);
  next.delete(id);
  const walk = (n: MindmapNode) => {
    next.delete(n.id!);
    n.children?.forEach(walk);
  };
  node.children?.forEach(walk);
  return next;
}

type LayoutNode = {
  node: MindmapNode;
  depth: number;
  x: number;
  y: number;
  parentId?: string;
};

function childrenShown(node: MindmapNode, expanded: Set<string>): boolean {
  return expanded.has(node.id!);
}

function buildVisibleLayout(root: MindmapNode, expanded: Set<string>): LayoutNode[] {
  const leaves: { id: string; y: number }[] = [];
  let leafY = 0;

  const walkMeasure = (node: MindmapNode, depth: number, parent: MindmapNode | null, ancestorsOk: boolean) => {
    const visible =
      depth === 0 || (ancestorsOk && (depth === 1 ? expanded.has(root.id!) : parent && expanded.has(parent.id!)));
    if (!visible) return;
    const showKids = node.children?.length && childrenShown(node, expanded);
    if (!showKids) {
      leaves.push({ id: node.id!, y: leafY });
      leafY += 1;
      return;
    }
    for (const c of node.children!) walkMeasure(c, depth + 1, node, true);
  };

  walkMeasure(root, 0, null, true);

  const leafCount = Math.max(leaves.length, 1);
  const gap = Math.max(MIN_Y_GAP, Y_GAP - Math.max(0, leafCount - 20) * 0.15);
  const leafYMap = new Map<string, number>();
  leaves.forEach((l, i) => leafYMap.set(l.id, i * (NODE_H + gap)));

  const out: LayoutNode[] = [];

  const walkLayout = (
    node: MindmapNode,
    depth: number,
    parent: MindmapNode | null,
    ancestorsOk: boolean,
    parentId?: string,
  ) => {
    const visible =
      depth === 0 || (ancestorsOk && (depth === 1 ? expanded.has(root.id!) : parent && expanded.has(parent.id!)));
    if (!visible) return;
    const showKids = node.children?.length && childrenShown(node, expanded);
    let y: number;
    if (!showKids) {
      y = leafYMap.get(node.id!) ?? 0;
    } else {
      const childYs: number[] = [];
      const collectY = (n: MindmapNode, d: number, p: MindmapNode) => {
        const vis = d === 0 || expanded.has(p.id!);
        if (!vis) return;
        const sk = n.children?.length && childrenShown(n, expanded);
        if (!sk) childYs.push(leafYMap.get(n.id!) ?? 0);
        else n.children?.forEach((c) => collectY(c, d + 1, n));
      };
      node.children?.forEach((c) => collectY(c, depth + 1, node));
      y = childYs.length ? childYs.reduce((a, b) => a + b, 0) / childYs.length : 0;
    }
    out.push({
      node,
      depth,
      x: depth * (NODE_W + X_GAP),
      y,
      parentId,
    });
    if (showKids) {
      for (const c of node.children!) walkLayout(c, depth + 1, node, true, node.id);
    }
  };

  walkLayout(root, 0, null, true);
  return out;
}

function edgePath(x1: number, y1: number, x2: number, y2: number) {
  const mx = (x1 + x2) / 2;
  return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
}

export function TrainingMindmapLearnerCard({
  imageUrl,
  treeData,
  caption,
}: {
  imageUrl?: string;
  treeData?: string;
  caption?: string;
}) {
  const tree = useMemo(() => {
    if (!treeData) return null;
    const n = normalizeTree(treeData);
    return n ? collectIds(n) : null;
  }, [treeData]);
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(tree?.id ? [tree.id] : []));
  const [pan, setPan] = useState({ x: 40, y: 40 });
  const [zoom, setZoom] = useState(1);
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  useEffect(() => {
    if (!open) {
      setPan({ x: 40, y: 40 });
      setZoom(1);
      setExpanded(new Set(tree?.id ? [tree.id] : []));
    }
  }, [open, tree?.id]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const layout = useMemo(() => (tree ? buildVisibleLayout(tree, expanded) : []), [tree, expanded]);

  const bounds = useMemo(() => {
    if (!layout.length) return { w: 400, h: 300 };
    let maxX = 0;
    let maxY = 0;
    for (const n of layout) {
      maxX = Math.max(maxX, n.x + NODE_W);
      maxY = Math.max(maxY, n.y + NODE_H);
    }
    return { w: maxX + 80, h: maxY + 80 };
  }, [layout]);

  const onToggle = useCallback(
    (id: string, node: MindmapNode) => {
      setExpanded((prev) => {
        if (prev.has(id)) return descendantsExpandedCollapse(prev, id, node);
        const next = new Set(prev);
        next.add(id);
        return next;
      });
    },
    [],
  );

  const fitToScreen = useCallback(() => {
    const el = viewportRef.current;
    if (!el || !layout.length) return;
    const pad = 32;
    const sx = (el.clientWidth - pad * 2) / bounds.w;
    const sy = (el.clientHeight - pad * 2) / bounds.h;
    const z = Math.min(1.4, Math.max(0.35, Math.min(sx, sy)));
    setZoom(z);
    setPan({ x: pad, y: pad });
  }, [bounds.h, bounds.w, layout.length]);

  useEffect(() => {
    if (open && layout.length) {
      const t = window.setTimeout(fitToScreen, 50);
      return () => window.clearTimeout(t);
    }
  }, [open, fitToScreen, layout.length]);

  if (!imageUrl) return null;

  return (
    <div className="relative my-3">
      {tree ? (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="absolute right-2 top-2 z-10 h-8 text-xs shadow-sm"
          onClick={() => setOpen(true)}
        >
          Mindmap
        </Button>
      ) : null}
      <img src={imageUrl} alt={caption || "Mindmap"} className="max-h-[480px] w-full rounded-md border border-border object-contain" />
      {caption ? <p className="mt-2 text-[13px] text-muted-foreground">{caption}</p> : null}
      {tree ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="flex h-[min(92vh,900px)] max-h-[92vh] w-[min(96vw,1200px)] max-w-[96vw] flex-col gap-0 overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
              <p className="text-sm font-semibold">Mindmap</p>
              <div className="flex flex-wrap gap-1">
                <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => setExpanded(allExpandableIds(tree))}>
                  Expand all
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => setExpanded(new Set(tree.id ? [tree.id] : []))}
                >
                  Collapse all
                </Button>
                <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setZoom((z) => Math.min(2.2, z + 0.15))}>
                  Zoom +
                </Button>
                <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setZoom((z) => Math.max(0.35, z - 0.15))}>
                  Zoom −
                </Button>
                <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={fitToScreen}>
                  Fit to screen
                </Button>
              </div>
            </div>
            <div
              ref={viewportRef}
              className="relative min-h-0 flex-1 cursor-grab overflow-hidden bg-muted/20 active:cursor-grabbing"
              onMouseDown={(e) => {
                if ((e.target as HTMLElement).closest("button")) return;
                dragging.current = true;
                dragStart.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
                const move = (ev: MouseEvent) => {
                  if (!dragging.current) return;
                  setPan({
                    x: dragStart.current.panX + (ev.clientX - dragStart.current.x),
                    y: dragStart.current.panY + (ev.clientY - dragStart.current.y),
                  });
                };
                const up = () => {
                  dragging.current = false;
                  window.removeEventListener("mousemove", move);
                  window.removeEventListener("mouseup", up);
                };
                window.addEventListener("mousemove", move);
                window.addEventListener("mouseup", up);
              }}
            >
              <div
                className="absolute origin-top-left"
                style={{ transform: `translate(${pan.x}px,${pan.y}px) scale(${zoom})`, width: bounds.w, height: bounds.h }}
              >
              <svg className="pointer-events-none absolute inset-0 overflow-visible" width={bounds.w} height={bounds.h}>
                {layout.map((item) => {
                  if (!item.parentId) return null;
                  const parent = layout.find((p) => p.node.id === item.parentId);
                  if (!parent) return null;
                  const x1 = parent.x + NODE_W;
                  const y1 = parent.y + NODE_H / 2;
                  const x2 = item.x;
                  const y2 = item.y + NODE_H / 2;
                  return (
                    <path
                      key={`${parent.node.id}-${item.node.id}`}
                      d={edgePath(x1, y1, x2, y2)}
                      fill="none"
                      className="stroke-border/80"
                      strokeWidth={2}
                    />
                  );
                })}
              </svg>
              {layout.map((item) => {
                const hasKids = Boolean(item.node.children?.length);
                const open = expanded.has(item.node.id!);
                const depthStyle = DEPTH_STYLES[item.depth % DEPTH_STYLES.length];
                return (
                  <div
                    key={item.node.id}
                    className={cn(
                      "absolute flex items-center rounded-full border px-3 py-1.5 text-xs font-medium shadow-sm motion-safe:transition-all motion-safe:duration-200",
                      depthStyle,
                    )}
                    style={{ left: item.x, top: item.y, width: NODE_W, minHeight: NODE_H }}
                  >
                    <span className="line-clamp-2 flex-1 leading-tight">{item.node.label}</span>
                    {hasKids ? (
                      <button
                        type="button"
                        aria-label={open ? "Collapse branch" : "Expand branch"}
                        className="ml-1 flex size-6 shrink-0 items-center justify-center rounded-full border border-border/60 bg-background/80 text-sm font-bold text-muted-foreground hover:bg-muted"
                        onClick={() => onToggle(item.node.id!, item.node)}
                      >
                        {open ? "‹" : "›"}
                      </button>
                    ) : null}
                  </div>
                );
              })}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}

export function parseMindmapTreeData(raw?: string) {
  if (!raw?.trim()) return null;
  const t = normalizeTree(raw);
  return t ? JSON.stringify(collectIds(t)) : null;
}