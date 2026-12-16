import { useCallback, useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type MindmapNode = { id?: string; label: string; children?: MindmapNode[] };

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
  const id = node.id || `${prefix}-${node.label.slice(0, 12)}`;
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

function TreeNode({
  node,
  depth,
  expanded,
  onToggle,
}: {
  node: MindmapNode;
  depth: number;
  expanded: Set<string>;
  onToggle: (id: string) => void;
}) {
  const id = node.id!;
  const open = expanded.has(id);
  const hasKids = Boolean(node.children?.length);
  return (
    <li className="list-none">
      <button
        type="button"
        className={cn(
          "mb-2 flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm motion-safe:transition-all",
          depth === 0 ? "border-primary/40 bg-primary/10 font-semibold" : "border-border bg-card hover:bg-muted/30",
        )}
        onClick={() => hasKids && onToggle(id)}
        aria-expanded={hasKids ? open : undefined}
      >
        {hasKids ? <span className="text-muted-foreground">{open ? "▴" : "▸"}</span> : <span className="w-3" />}
        <span>{node.label}</span>
      </button>
      {hasKids && open ? (
        <ul className="ml-4 border-l border-dashed border-border pl-3 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-200">
          {node.children!.map((c) => (
            <TreeNode key={c.id} node={c} depth={depth + 1} expanded={expanded} onToggle={onToggle} />
          ))}
        </ul>
      ) : null}
    </li>
  );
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
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (!open) {
      setPan({ x: 0, y: 0 });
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

  const onToggle = useCallback((id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  if (!imageUrl) return null;

  return (
    <div className="relative my-3 rounded-xl border border-border bg-card p-3">
      {tree ? (
        <Button type="button" size="sm" variant="secondary" className="absolute right-3 top-3 z-10 h-8 text-xs" onClick={() => setOpen(true)}>
          Mindmap
        </Button>
      ) : null}
      <img src={imageUrl} alt={caption || "Mindmap"} className="max-h-[480px] w-full rounded-md object-contain" />
      {caption ? <p className="mt-2 text-[13px] text-muted-foreground">{caption}</p> : null}
      {tree ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-h-[92vh] max-w-3xl overflow-hidden p-0" onPointerDownOutside={() => setOpen(false)}>
            <div className="flex items-center justify-between border-b px-4 py-2">
              <p className="text-sm font-semibold">Interactive mindmap</p>
              <div className="flex flex-wrap gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => setExpanded(allExpandableIds(tree))}
                >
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
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => {
                    setExpanded(new Set(tree.id ? [tree.id] : []));
                    setPan({ x: 0, y: 0 });
                    setZoom(1);
                  }}
                >
                  Reset
                </Button>
              </div>
            </div>
            <div
              className="max-h-[70vh] overflow-auto p-4"
              onWheel={(e) => {
                e.preventDefault();
                setZoom((z) => Math.min(2, Math.max(0.6, z - e.deltaY * 0.0015)));
              }}
              onMouseDown={(e) => {
                const startX = e.clientX - pan.x;
                const startY = e.clientY - pan.y;
                const move = (ev: MouseEvent) => setPan({ x: ev.clientX - startX, y: ev.clientY - startY });
                const up = () => {
                  window.removeEventListener("mousemove", move);
                  window.removeEventListener("mouseup", up);
                };
                window.addEventListener("mousemove", move);
                window.addEventListener("mouseup", up);
              }}
            >
              <ul
                className="min-w-[280px] origin-top-left"
                style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
              >
                <TreeNode node={tree} depth={0} expanded={expanded} onToggle={onToggle} />
              </ul>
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