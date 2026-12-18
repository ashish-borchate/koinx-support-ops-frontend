import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { enqueuePageView } from "@/lib/page-usage";

export function PageUsageTracker() {
  const { user, viewAs } = useAuth();
  const location = useLocation();
  const lastKey = useRef("");

  useEffect(() => {
    if (!user || viewAs) return;
    const key = `${location.pathname}${location.search}`;
    if (key === lastKey.current) return;
    lastKey.current = key;
    const handle = window.setTimeout(() => {
      enqueuePageView(location);
    }, 400);
    return () => clearTimeout(handle);
  }, [location, user, viewAs]);

  useEffect(() => {
    if (!user || viewAs) return;
    const onHide = () => {
      enqueuePageView({ pathname: location.pathname, search: location.search, hash: "", state: null, key: "default" });
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [location.pathname, location.search, user, viewAs]);

  return null;
}