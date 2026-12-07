import { useEffect, useRef, useState } from "react";
import { fetchApiBlob, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

type Props = {
  exotelId: string;
  className?: string;
  label?: string;
};

export function CallRecordingListen({ exotelId, className, label = "Listen" }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    return () => {
      if (src) URL.revokeObjectURL(src);
    };
  }, [src]);

  useEffect(() => {
    if (src && audioRef.current) {
      void audioRef.current.play().catch(() => {
        /* user can press play on controls */
      });
    }
  }, [src]);

  return (
    <span className="inline-flex max-w-full flex-col gap-1">
      <button
        type="button"
        disabled={loading || !exotelId}
        className={cn(
          "text-left text-primary underline-offset-2 hover:underline disabled:opacity-60",
          className,
        )}
        onClick={async () => {
          if (!exotelId || loading) return;
          if (src) {
            audioRef.current?.play().catch(() => undefined);
            return;
          }
          setLoading(true);
          setError(null);
          try {
            const blob = await fetchApiBlob(
              `/api/call-analytics/records/${encodeURIComponent(exotelId)}/recording`,
            );
            const objectUrl = URL.createObjectURL(blob);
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
        }}
      >
        {loading ? "Loading…" : label}
      </button>
      {src ? (
        <audio ref={audioRef} controls preload="metadata" src={src} className="h-8 w-full max-w-[220px]" />
      ) : null}
      {error ? <span className="text-[10px] leading-tight text-destructive">{error}</span> : null}
    </span>
  );
}