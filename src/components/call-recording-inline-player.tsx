import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Pause, Play } from "lucide-react";
import { HubIconButton } from "@/components/design/hub-icon-button";
import { Button } from "@/components/ui/button";
import { fetchApiBlob, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

const listeners = new Set<(id: string | null) => void>();

function requestPlay(exotelId: string) {
  for (const fn of listeners) fn(exotelId);
}

export function CallRecordingInlinePlayer({
  exotelId,
  open,
  onToggle,
  className,
  colSpan = 6,
}: {
  exotelId: string;
  open: boolean;
  onToggle: () => void;
  className?: string;
  colSpan?: number;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(null);
  const loadedForRef = useRef<string | null>(null);

  useEffect(() => {
    const onActive = (id: string | null) => {
      if (id !== exotelId) {
        audioRef.current?.pause();
        setPlaying(false);
      }
    };
    listeners.add(onActive);
    return () => {
      listeners.delete(onActive);
    };
  }, [exotelId]);

  const revokeSrc = useCallback(() => {
    if (src) URL.revokeObjectURL(src);
    setSrc(null);
    loadedForRef.current = null;
  }, [src]);

  useEffect(() => () => {
    if (src) URL.revokeObjectURL(src);
  }, [src]);

  async function loadRecording() {
    if (!exotelId || loading) return;
    if (src && loadedForRef.current === exotelId) return;
    if (loadedForRef.current !== exotelId) revokeSrc();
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
      setError(err instanceof ApiError ? err.message : "Could not load recording.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) {
      requestPlay(exotelId);
      void loadRecording();
    } else {
      audioRef.current?.pause();
      setPlaying(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, exotelId]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = rate;
  }, [rate, src]);

  function togglePlay() {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      requestPlay(exotelId);
      void el.play().then(() => setPlaying(true)).catch(() => undefined);
    }
  }

  const speeds = [1, 1.5, 2] as const;

  if (!open) return null;

  return (
    <tr className={cn("bg-muted/20", className)}>
      <td colSpan={colSpan} className="px-2 py-3">
        <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3">
          {loading ? <span className="text-xs text-muted-foreground">Loading audio…</span> : null}
          {error ? <span className="text-xs text-destructive">{error}</span> : null}
          {src ? (
            <>
              <audio
                ref={audioRef}
                src={src}
                preload="metadata"
                className="hidden"
                onTimeUpdate={() => setCurrent(audioRef.current?.currentTime ?? 0)}
                onLoadedMetadata={() => setDuration(audioRef.current?.duration ?? 0)}
                onEnded={() => setPlaying(false)}
              />
              <HubIconButton
                label={playing ? "Pause" : "Play recording"}
                variant="outline"
                className="h-8 w-8"
                onClick={togglePlay}
              >
                {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </HubIconButton>
              <input
                type="range"
                min={0}
                max={duration || 1}
                value={current}
                className="min-w-[120px] flex-1"
                onChange={(e) => {
                  const t = Number(e.target.value);
                  if (audioRef.current) audioRef.current.currentTime = t;
                  setCurrent(t);
                }}
              />
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {fmtTime(current)} / {fmtTime(duration)}
              </span>
              <div className="flex gap-1">
                {speeds.map((s) => (
                  <Button
                    key={s}
                    type="button"
                    size="sm"
                    variant={rate === s ? "secondary" : "ghost"}
                    className="h-7 px-2 text-xs"
                    onClick={() => setRate(s)}
                  >
                    {s}×
                  </Button>
                ))}
              </div>
              <Button type="button" size="sm" variant="outline" className="h-7 gap-1" asChild>
                <a href={src} download={`call-${exotelId}.mp3`}>
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
              </Button>
            </>
          ) : null}
          <Button type="button" size="sm" variant="ghost" className="ml-auto h-7" onClick={onToggle}>
            Close
          </Button>
        </div>
      </td>
    </tr>
  );
}

function fmtTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function CallRecordingPlayButton({
  hasRecording,
  expanded,
  onToggle,
}: {
  exotelId: string;
  hasRecording: boolean;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <HubIconButton
      label={hasRecording ? "Play recording" : "No recording"}
      variant="ghost"
      className="h-7 w-7"
      disabled={!hasRecording}
      onClick={hasRecording ? onToggle : undefined}
    >
      <Play className={cn("h-3.5 w-3.5", expanded && "text-primary")} />
    </HubIconButton>
  );
}