import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type MindmapNode = { id?: string; label: string; children?: MindmapNode[] };

const NODE_W = 300;
const MAX_NODE_W = 320;
const X_GAP = 72;
const Y_GAP = 10;
const MIN_Y_GAP = 6;

const ROOT_NODE_CLASS =
  "bg-violet-500/18 text-violet-950 border-violet-400/45 dark:bg-violet-500/22 dark:text-violet-50";

/** One hue per first-level branch; root stays neutral violet. */
const BRANCH_PALETTES = [
  {
    node: "bg-sky-500/16 text-sky-950 border-sky-400/45 dark:bg-sky-500/22 dark:text-sky-50",
    child: "bg-sky-500/11 text-sky-950 border-sky-400/35 dark:bg-sky-500/14 dark:text-sky-100",
    stroke: "rgb(56 189 248 / 0.55)",
  },
  {
    node: "bg-emerald-500/16 text-emerald-950 border-emerald-400/45 dark:bg-emerald-500/22 dark:text-emerald-50",
    child: "bg-emerald-500/11 text-emerald-950 border-emerald-400/35 dark:bg-emerald-500/14 dark:text-emerald-100",
    stroke: "rgb(52 211 153 / 0.55)",
  },
  {
    node: "bg-amber-500/18 text-amber-950 border-amber-400/45 dark:bg-amber-500/22 dark:text-amber-50",
    child: "bg-amber-500/12 text-amber-950 border-amber-400/35 dark:bg-amber-500/14 dark:text-amber-100",
    stroke: "rgb(251 191 36 / 0.55)",
  },
  {
    node: "bg-rose-500/16 text-rose-950 border-rose-400/45 dark:bg-rose-500/22 dark:text-rose-50",
    child: "bg-rose-500/11 text-rose-950 border-rose-400/35 dark:bg-rose-500/14 dark:text-rose-100",
    stroke: "rgb(244 114 182 / 0.55)",
  },
  {
    node: "bg-cyan-500/16 text-cyan-950 border-cyan-400/45 dark:bg-cyan-500/22 dark:text-cyan-50",
    child: "bg-cyan-500/11 text-cyan-950 border-cyan-400/35 dark:bg-cyan-500/14 dark:text-cyan-100",
    stroke: "rgb(34 211 238 / 0.55)",
  },
  {
    node: "bg-indigo-500/16 text-indigo-950 border-indigo-400/45 dark:bg-indigo-500/22 dark:text-indigo-50",
    child: "bg-indigo-500/11 text-indigo-950 border-indigo-400/35 dark:bg-indigo-500/14 dark:text-indigo-100",
    stroke: "rgb(129 140 248 / 0.55)",
  },
];

function labelLineCount(label: string): number {
  const charsPerLine = 34;
  return Math.min(3, Math.max(1, Math.ceil(label.length / charsPerLine)));
}

function nodeHeight(label: string): number {
  return labelLineCount(label) * 16 + 14;
}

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
  h: number;
  parentId?: string;
  branchIdx: number;
};

function childrenShown(node: MindmapNode, expanded: Set<string>): boolean {
  return expanded.has(node.id!);
}

function buildVisibleLayout(root: MindmapNode, expanded: Set<string>): LayoutNode[] {
  const leaves: { id: string; y: number; h: number }[] = [];
  let leafY = 0;

  const walkMeasure = (node: MindmapNode, depth: number, parent: MindmapNode | null, ancestorsOk: boolean) => {
    const visible =
      depth === 0 || (ancestorsOk && (depth === 1 ? expanded.has(root.id!) : parent && expanded.has(parent.id!)));
    if (!visible) return;
    const showKids = node.children?.length && childrenShown(node, expanded);
    const h = nodeHeight(node.label);
    if (!showKids) {
      leaves.push({ id: node.id!, y: leafY, h });
      leafY += h + MIN_Y_GAP;
      return;
    }
    for (const c of node.children!) walkMeasure(c, depth + 1, node, true);
  };

  walkMeasure(root, 0, null, true);

  const leafCount = Math.max(leaves.length, 1);
  const gap = Math.max(MIN_Y_GAP, Y_GAP - Math.max(0, leafCount - 20) * 0.15);
  const leafYMap = new Map<string, number>();
  const leafHMap = new Map<string, number>();
  let yCursor = 0;
  leaves.forEach((l, i) => {
    leafYMap.set(l.id, yCursor);
    leafHMap.set(l.id, l.h);
    yCursor += l.h + (i < leaves.length - 1 ? gap : 0);
  });

  const out: LayoutNode[] = [];

  const walkLayout = (
    node: MindmapNode,
    depth: number,
    parent: MindmapNode | null,
    ancestorsOk: boolean,
    parentId?: string,
    branchIdx = -1,
  ) => {
    const visible =
      depth === 0 || (ancestorsOk && (depth === 1 ? expanded.has(root.id!) : parent && expanded.has(parent.id!)));
    if (!visible) return;
    const showKids = node.children?.length && childrenShown(node, expanded);
    const h = nodeHeight(node.label);
    let y: number;
    if (!showKids) {
      y = leafYMap.get(node.id!) ?? 0;
    } else {
      const childYs: number[] = [];
      const collectY = (n: MindmapNode, d: number, p: MindmapNode) => {
        const vis = d === 0 || expanded.has(p.id!);
        if (!vis) return;
        const sk = n.children?.length && childrenShown(n, expanded);
        if (!sk) childYs.push((leafYMap.get(n.id!) ?? 0) + (leafHMap.get(n.id!) ?? h) / 2);
        else n.children?.forEach((c) => collectY(c, d + 1, n));
      };
      node.children?.forEach((c) => collectY(c, depth + 1, node));
      const centerY =
        childYs.length > 0 ? childYs.reduce((a, b) => a + b, 0) / childYs.length - h / 2 : (leafYMap.get(node.id!) ?? 0);
      y = centerY;
    }
    out.push({
      node,
      depth,
      x: depth * (NODE_W + X_GAP),
      y,
      h,
      parentId,
      branchIdx,
    });
    if (showKids) {
      for (let i = 0; i < node.children!.length; i++) {
        const c = node.children![i];
        const childBranch = depth === 0 ? i : branchIdx;
        walkLayout(c, depth + 1, node, true, node.id, childBranch);
      }
    }
  };

  walkLayout(root, 0, null, true);
  return out;
}

function edgePath(x1: number, y1: number, x2: number, y2: number) {
  const mx = (x1 + x2) / 2;
  return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
}

function nodeVisual(depth: number, branchIdx: number) {
  if (depth === 0) return { className: ROOT_NODE_CLASS, stroke: "rgb(139 92 246 / 0.45)" };
  const palette = BRANCH_PALETTES[((branchIdx % BRANCH_PALETTES.length) + BRANCH_PALETTES.length) % BRANCH_PALETTES.length]!;
  return {
    className: depth === 1 ? palette.node : palette.child,
    stroke: palette.stroke,
  };
}

export function TrainingMindmapLearnerCard({
  imageUrl,
  treeData,
  caption: _caption,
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
  const [zoomed, setZoomed] = useState(false);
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
      maxX = Math.max(maxX, n.x + MAX_NODE_W);
      maxY = Math.max(maxY, n.y + n.h);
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
    <div className="relative my-4 w-full">
      {tree ? (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="absolute right-0 top-0 z-10 h-8 text-xs shadow-sm"
          onClick={() => setOpen(true)}
        >
          Mindmap
        </Button>
      ) : null}
      <button
        type="button"
        className="block w-full cursor-zoom-in text-left"
        onClick={() => setZoomed(true)}
        aria-label="Zoom mindmap image"
      >
        <img
          src={imageUrl}
          alt=""
          className="w-full rounded-md border border-border object-contain object-left"
        />
      </button>
      <Dialog open={zoomed} onOpenChange={setZoomed}>
        <DialogContent className="max-h-[92vh] max-w-[96vw] overflow-auto p-2">
          <img src={imageUrl} alt="" className="h-auto w-full" />
        </DialogContent>
      </Dialog>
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
                  const stroke = nodeVisual(item.depth, item.branchIdx).stroke;
                  const x1 = parent.x + NODE_W;
                  const y1 = parent.y + parent.h / 2;
                  const x2 = item.x;
                  const y2 = item.y + item.h / 2;
                  return (
                    <path
                      key={`${parent.node.id}-${item.node.id}`}
                      d={edgePath(x1, y1, x2, y2)}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={2}
                    />
                  );
                })}
              </svg>
              {layout.map((item) => {
                const hasKids = Boolean(item.node.children?.length);
                const branchOpen = expanded.has(item.node.id!);
                const visual = nodeVisual(item.depth, item.branchIdx);
                return (
                  <div
                    key={item.node.id}
                    className={cn(
                      "absolute flex items-start gap-1 rounded-xl border px-3 py-2 text-left text-xs font-medium leading-snug shadow-sm motion-safe:transition-all motion-safe:duration-200",
                      visual.className,
                    )}
                    style={{ left: item.x, top: item.y, width: NODE_W, maxWidth: MAX_NODE_W, minHeight: item.h }}
                  >
                    <span className="min-w-0 flex-1 whitespace-normal break-words">{item.node.label}</span>
                    {hasKids ? (
                      <button
                        type="button"
                        aria-label={branchOpen ? "Collapse branch" : "Expand branch"}
                        className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-border/60 bg-background/80 text-sm font-bold text-muted-foreground hover:bg-muted"
                        onClick={() => onToggle(item.node.id!, item.node)}
                      >
                        {branchOpen ? "‹" : "›"}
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