import { Database, History, Loader2, RefreshCw, Settings, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

type Tile = {
  id: string;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
};

function TileButton({ tile }: { tile: Tile }) {
  return (
    <button
      type="button"
      disabled={tile.disabled || tile.loading}
      onClick={tile.onClick}
      className={cn(
        "flex flex-col items-center gap-1.5 rounded-lg border border-border bg-card p-3 text-center transition-colors",
        "hover:border-primary/40 hover:bg-muted/40 disabled:opacity-50",
      )}
    >
      <span className="flex size-9 items-center justify-center rounded-md bg-muted text-foreground">
        {tile.loading ? <Loader2 className="size-4 animate-spin" /> : tile.icon}
      </span>
      <span className="text-[11px] font-medium leading-tight">{tile.label}</span>
    </button>
  );
}

export function SupportAnalyticsControlPanel({
  canSync,
  syncPending,
  onSync,
  canSyncHistory,
  onSyncHistory,
  canPresencePolicy,
  onPresencePolicy,
  canHistorical,
  onManageHistorical,
}: {
  canSync: boolean;
  syncPending: boolean;
  onSync: () => void;
  canSyncHistory: boolean;
  onSyncHistory: () => void;
  canPresencePolicy: boolean;
  onPresencePolicy: () => void;
  canHistorical: boolean;
  onManageHistorical: () => void;
}) {
  const dataTiles: Tile[] = [
    canSync
      ? {
          id: "sync",
          label: syncPending ? "Syncing…" : "Sync Freshdesk",
          icon: syncPending ? <RefreshCw className="size-4" /> : <Database className="size-4" />,
          onClick: onSync,
          disabled: syncPending,
          loading: syncPending,
        }
      : null,
    canSyncHistory
      ? { id: "history", label: "Sync history", icon: <History className="size-4" />, onClick: onSyncHistory }
      : null,
    canHistorical
      ? { id: "historical", label: "Historical data", icon: <Database className="size-4" />, onClick: onManageHistorical }
      : null,
  ].filter(Boolean) as Tile[];

  const setupTiles: Tile[] = [
    canPresencePolicy
      ? {
          id: "presence",
          label: "Presence policy",
          icon: <Settings2 className="size-4" />,
          onClick: onPresencePolicy,
        }
      : null,
  ].filter(Boolean) as Tile[];

  if (!dataTiles.length && !setupTiles.length) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="icon" className="size-9 shrink-0" aria-label="Settings" title="Settings">
          <Settings className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(20rem,calc(100vw-2rem))] p-3">
        <p className="mb-3 text-sm font-semibold">Control panel</p>
        {dataTiles.length ? (
          <div className="mb-3">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Data</p>
            <div className="grid grid-cols-3 gap-2">
              {dataTiles.map((t) => (
                <TileButton key={t.id} tile={t} />
              ))}
            </div>
          </div>
        ) : null}
        {setupTiles.length ? (
          <div>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Setup</p>
            <div className="grid grid-cols-2 gap-2">
              {setupTiles.map((t) => (
                <TileButton key={t.id} tile={t} />
              ))}
            </div>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}