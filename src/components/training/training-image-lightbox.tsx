import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export function TrainingLearnerImage({
  src,
  alt,
  caption,
  maxWidthPx,
}: {
  src: string;
  alt: string;
  caption?: string;
  maxWidthPx?: number;
}) {
  const [loaded, setLoaded] = useState(false);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [open, setOpen] = useState(false);
  const zoomRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);

  const onImgLoad = useCallback(
    (e: React.SyntheticEvent<HTMLImageElement>) => {
      const img = e.currentTarget;
      const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
      const naturalW = img.naturalWidth / dpr;
      const naturalH = img.naturalHeight / dpr;
      const capW = maxWidthPx ?? Number.POSITIVE_INFINITY;
      const displayW = Math.min(naturalW, capW);
      const displayH = naturalH * (displayW / naturalW);
      setDims({ w: displayW, h: Math.min(displayH, 480) });
      setLoaded(true);
    },
    [maxWidthPx],
  );

  useEffect(() => {
    if (!open) setZoom(1);
  }, [open]);

  const onWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    setZoom((z) => Math.min(4, Math.max(0.5, z - e.deltaY * 0.002)));
  }, []);

  const ratio = dims ? `${dims.w} / ${Math.min(dims.h, 480)}` : "16 / 9";

  return (
    <>
      <figure className="mx-auto my-3 w-full max-w-full">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="block w-full rounded-xl border border-border bg-muted/20 p-2 text-left transition-shadow hover:shadow-[0_4px_16px_rgba(18,24,38,.06)]"
        >
          <div className="relative flex min-h-[4rem] w-full items-center justify-center">
            {!loaded ? (
              <div
                className="absolute inset-0 animate-pulse rounded-lg bg-muted/50"
                style={{ aspectRatio: ratio, maxHeight: 480 }}
                aria-hidden
              />
            ) : null}
            <img
              src={src}
              alt={alt}
              loading="lazy"
              decoding="async"
              onLoad={onImgLoad}
              className={cn("mx-auto max-h-[480px] w-auto max-w-full object-contain", !loaded && "opacity-0")}
              style={dims ? { width: dims.w, maxWidth: "100%" } : undefined}
            />
          </div>
        </button>
        {caption ? <figcaption className="mt-2 text-center text-[13px] leading-[18px] text-muted-foreground">{caption}</figcaption> : null}
      </figure>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="max-h-[95vh] max-w-[min(96vw,1200px)] border-0 bg-black/90 p-2 shadow-none"
          onPointerDownOutside={() => setOpen(false)}
        >
          <div
            ref={zoomRef}
            className="flex max-h-[88vh] items-center justify-center overflow-auto"
            onWheel={onWheel}
          >
            <img
              src={src}
              alt={alt}
              className="max-h-[85vh] w-auto max-w-full object-contain transition-transform duration-100"
              style={{ transform: `scale(${zoom})` }}
            />
          </div>
          <p className="text-center text-xs text-white/70">Scroll to zoom · Esc or click outside to close</p>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** @deprecated use TrainingLearnerImage */
export function TrainingImageLightbox(props: { src: string; alt: string; caption?: string }) {
  return <TrainingLearnerImage {...props} />;
}