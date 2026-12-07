import { useCallback, useEffect, useRef, useState } from "react";
import { Headphones, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fetchApiBlob, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

type Props = {
  exotelId: string;
  className?: string;
  label?: string;
};

export function CallRecordingListen({ exotelId, className, label = "Listen" }: Props) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const loadedForRef = useRef<string | null>(null);

  const revokeSrc = useCallback(() => {
    if (src) URL.revokeObjectURL(src);
    setSrc(null);
    loadedForRef.current = null;
  }, [src]);

  useEffect(() => {
    return () => {
      if (src) URL.revokeObjectURL(src);
    };
  }, [src]);

  useEffect(() => {
    if (!open) {
      audioRef.current?.pause();
      return;
    }
    if (src && audioRef.current) {
      void audioRef.current.play().catch(() => undefined);
    }
  }, [open, src]);

  async function loadRecording() {
    if (!exotelId || loading) return;
    if (src && loadedForRef.current === exotelId) return;
    if (loadedForRef.current !== exotelId) {
      revokeSrc();
    }
    setLoading(true);
    setError(null);
    try {
      const blob = await fetchApiBlob(
        `/api/call-analytics/records/${encodeURIComponent(exotelId)}/recording`,
      );
      const objectUrl = URL.createObjectURL(blob);
      loadedForRef.current = exotelId;
      setSrc(objectUrl);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Could not load recording.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) void loadRecording();
        else audioRef.current?.pause();
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="link"
          size="sm"
          disabled={!exotelId}
          className={cn("h-auto gap-1.5 px-0 text-primary underline-offset-2", className)}
        >
          <Headphones className="size-3.5 shrink-0 opacity-80" aria-hidden />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="left"
        sideOffset={8}
        className="z-[250] w-[min(calc(100vw-2rem),20rem)] space-y-3 p-4"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">Call recording</p>
            <p className="truncate text-[11px] text-muted-foreground">Exotel ID · {exotelId}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 shrink-0"
            aria-label="Close player"
            onClick={() => setOpen(false)}
          >
            <X className="size-4" />
          </Button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/40 px-3 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-5 animate-spin text-primary" aria-hidden />
            Loading audio…
          </div>
        ) : null}

        {error ? (
          <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        ) : null}

        {src && !loading ? (
          <div className="rounded-lg border bg-card p-3 shadow-sm">
            <audio
              ref={audioRef}
              controls
              preload="metadata"
              src={src}
              className="h-10 w-full min-w-0 [&::-webkit-media-controls-panel]:bg-transparent"
            />
            <p className="mt-2 text-[10px] text-muted-foreground">
              Use the controls to play, pause, and adjust volume.
            </p>
          </div>
        ) : null}

        {!loading && !src && !error ? (
          <Button type="button" size="sm" className="w-full" onClick={() => void loadRecording()}>
            Retry load
          </Button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}