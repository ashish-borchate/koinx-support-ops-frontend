import { cn } from "@/lib/utils";

export function TrainingHubUnderlineTabs({
  tabs,
  value,
  onValueChange,
}: {
  tabs: { id: string; label: string }[];
  value: string;
  onValueChange: (id: string) => void;
}) {
  return (
    <div className="border-b border-border">
      <div className="flex flex-wrap gap-0">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onValueChange(tab.id)}
            className={cn(
              "shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
              value === tab.id
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:border-primary/30 hover:text-foreground",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
    </div>
  );
}