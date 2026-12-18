import type { Location } from "react-router-dom";
import { api } from "@/lib/api";

type PendingEvent = {
  pageKey: string;
  tab: string;
  path: string;
  viewedAt: string;
};

const queue: PendingEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | undefined;

function pageKeyFromPath(pathname: string): string {
  if (pathname === "/") return "Home";
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] === "live-ops" && parts[1]) return `Live Ops · ${parts[1].replace(/-/g, " ")}`;
  if (parts[0] === "qa") return parts[1] ? `QA · ${parts[1].replace(/-/g, " ")}` : "QA";
  if (parts[0] === "admin") return parts[1] ? `Admin · ${parts[1].replace(/-/g, " ")}` : "Admin";
  return parts.map((p) => p.replace(/-/g, " ")).join(" · ") || pathname;
}

export function resolvePageView(location: Location): { pageKey: string; tab: string; path: string } {
  const tab = new URLSearchParams(location.search).get("tab") || "";
  return {
    pageKey: pageKeyFromPath(location.pathname),
    tab,
    path: `${location.pathname}${location.search}`,
  };
}

async function flushPageUsage() {
  flushTimer = undefined;
  if (!queue.length) return;
  const batch = queue.splice(0, 40);
  try {
    await api("/api/page-usage/batch", {
      method: "POST",
      body: JSON.stringify({ events: batch }),
    });
  } catch {
  }
  if (queue.length) scheduleFlush();
}

function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    void flushPageUsage();
  }, 2000);
}

export function enqueuePageView(location: Location) {
  const { pageKey, tab, path } = resolvePageView(location);
  queue.push({
    pageKey,
    tab,
    path,
    viewedAt: new Date().toISOString(),
  });
  if (queue.length >= 20) {
    void flushPageUsage();
    return;
  }
  scheduleFlush();
}