import { useState } from "react";
import { fetchApiBlob } from "@/lib/api";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

type Props = {
  exotelId: string;
  className?: string;
  label?: string;
};

export function CallRecordingListen({ exotelId, className, label = "Listen" }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="inline-flex flex-col gap-0.5">
      <button
        type="button"
        disabled={loading || !exotelId}
        className={cn(
          "text-left text-primary underline-offset-2 hover:underline disabled:opacity-60",
          className,
        )}
        onClick={async () => {
          if (!exotelId || loading) return;
          setLoading(true);
          setError(null);
          try {
            const blob = await fetchApiBlob(
              `/api/call-analytics/records/${encodeURIComponent(exotelId)}/recording`,
            );
            const objectUrl = URL.createObjectURL(blob);
            const w = window.open(objectUrl, "_blank", "noopener,noreferrer");
            if (!w) {
              setError("Allow pop-ups to play the recording.");
              URL.revokeObjectURL(objectUrl);
              return;
            }
            window.setTimeout(() => URL.revokeObjectURL(objectUrl), 5 * 60_000);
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
      {error ? <span className="text-[10px] leading-tight text-destructive">{error}</span> : null}
    </span>
  );
}