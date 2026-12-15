import { useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";

export function TrainingImageLightbox({ src, alt, caption }: { src: string; alt: string; caption?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="block w-full text-left">
        <img
          src={src}
          alt={alt}
          className="max-h-[520px] w-full rounded-2xl border border-border object-contain transition-shadow duration-150 hover:shadow-[0_4px_16px_rgba(18,24,38,.06)]"
        />
      </button>
      {caption ? <figcaption className="mt-2 text-center text-[13px] leading-[18px] text-muted-foreground">{caption}</figcaption> : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-4xl border bg-background p-2">
          <img src={src} alt={alt} className="max-h-[85vh] w-full rounded-lg object-contain" />
        </DialogContent>
      </Dialog>
    </>
  );
}