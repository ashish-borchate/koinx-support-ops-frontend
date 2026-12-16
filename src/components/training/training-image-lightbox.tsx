import { useCallback, useEffect, useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const DEFAULT_MAX_W = 640;
const DEFAULT_MAX_H = 360;

export function TrainingLearnerImage({
  src,
  alt,
  caption,
  maxWidthPx,
  fullWidth,
}: {
  src: string;
  alt: string;
  caption?: string;
  maxWidthPx?: number;
  fullWidth?: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(1);

  const capW = fullWidth ? undefined : (maxWidthPx ?? DEFAULT_MAX_W);
  const capH = DEFAULT_MAX_H;

  const onImgLoad = useCallback(() => {
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!open) setZoom(1);
  }, [open]);

  const onWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    setZoom((z) => Math.min(4, Math.max(0.5, z - e.deltaY * 0.002)));
  }, []);

  return (
    <>
      <figure className={cn("my-3 w-full max-w-full mx-auto flex flex-col items-center", !fullWidth && "max-w-[640px]")}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="block w-full rounded-lg border border-border/50 bg-transparent p-0 text-center transition-shadow hover:shadow-[0_4px_16px_rgba(18,24,38,.06)]"
        >
          <div className="relative min-h-[3rem] w-full">
            {!loaded ? (
              <div className="aspect-video w-full max-h-[360px] animate-pulse rounded-lg bg-muted/40" aria-hidden />
            ) : null}
            <img
              src={src}
              alt={alt}
              loading="lazy"
              decoding="async"
              onLoad={onImgLoad}
              className={cn(
                "mx-auto block max-h-[360px] w-auto max-w-full object-contain object-center",
                !loaded && "absolute inset-0 h-full w-full opacity-0",
              )}
              style={{
                maxWidth: capW ? `min(100%, ${capW}px)` : "100%",
                maxHeight: capH,
              }}
            />
          </div>
        </button>
        {caption ? <figcaption className="mt-2 text-left text-[13px] leading-[18px] text-muted-foreground">{caption}</figcaption> : null}
      </figure>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="max-h-[95vh] max-w-[min(98vw,1280px)] border border-border/60 bg-background p-1 shadow-lg"
          onPointerDownOutside={() => setOpen(false)}
        >
          <div className="flex max-h-[90vh] items-center justify-center overflow-auto p-1" onWheel={onWheel}>
            <img
              src={src}
              alt={alt}
              className="max-h-[88vh] w-auto max-w-full object-contain transition-transform duration-100"
              style={{ transform: `scale(${zoom})` }}
            />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** @deprecated use TrainingLearnerImage */
export function TrainingImageLightbox(props: { src: string; alt: string; caption?: string }) {
  return <TrainingLearnerImage {...props} />;
}