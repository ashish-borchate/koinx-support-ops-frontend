export type ParsedTrainingVideo = {
  embedUrl: string;
  provider: "youtube" | "loom";
};

const YT_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "www.youtube-nocookie.com",
  "youtube-nocookie.com",
]);

const LOOM_HOSTS = new Set(["loom.com", "www.loom.com"]);

export function parseTrainingVideoInput(raw: string, startSeconds = 0): ParsedTrainingVideo | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let url: URL;
  try {
    url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const fullHost = url.hostname.toLowerCase();

  if (LOOM_HOSTS.has(fullHost) || host === "loom.com") {
    const shareId = url.pathname.split("/").filter(Boolean).pop();
    if (!shareId) return null;
    return { provider: "loom", embedUrl: `https://www.loom.com/embed/${shareId}` };
  }

  if (YT_HOSTS.has(fullHost) || YT_HOSTS.has(host)) {
    let videoId = "";
    if (url.hostname.includes("youtu.be")) {
      videoId = url.pathname.replace(/^\//, "").split("/")[0];
    } else {
      videoId = url.searchParams.get("v") || "";
      if (!videoId && url.pathname.startsWith("/embed/")) {
        videoId = url.pathname.split("/")[2] || "";
      }
      if (!videoId && url.pathname.startsWith("/shorts/")) {
        videoId = url.pathname.split("/")[2] || "";
      }
    }
    if (!videoId) return null;
    const start = Number.isFinite(startSeconds) && startSeconds > 0 ? `&start=${Math.floor(startSeconds)}` : "";
    const nocookie = fullHost.includes("youtube-nocookie.com");
    const base = nocookie ? "https://www.youtube-nocookie.com/embed/" : "https://www.youtube.com/embed/";
    return { provider: "youtube", embedUrl: `${base}${videoId}?rel=0${start}` };
  }
  return null;
}

export function isAllowedEmbedUrl(embedUrl: string) {
  try {
    const u = new URL(embedUrl);
    const h = u.hostname.toLowerCase();
    return (
      h === "www.youtube.com" ||
      h === "youtube.com" ||
      h === "www.youtube-nocookie.com" ||
      h === "youtube-nocookie.com" ||
      h === "www.loom.com" ||
      h === "loom.com"
    );
  } catch {
    return false;
  }
}