export class ApiError extends Error {
  status: number;
  payload?: Record<string, unknown>;
  constructor(status: number, message: string, payload?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

const TOKEN_KEY = "koinx_token";
const VIEW_AS_KEY = "koinx_view_as";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function getViewAs() {
  return sessionStorage.getItem(VIEW_AS_KEY);
}

export function setViewAs(userId: string | null) {
  if (userId) sessionStorage.setItem(VIEW_AS_KEY, userId);
  else sessionStorage.removeItem(VIEW_AS_KEY);
}

export function apiUrl(path: string) {
  const base = String(import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
  return `${base}${path}`;
}

const isProdClient = import.meta.env.PROD;

const HUB_UNAVAILABLE_MESSAGE = "Hub is temporarily unavailable. Retrying…";

function apiUnreachableMessage(): string {
  if (isProdClient) return HUB_UNAVAILABLE_MESSAGE;
  return "Cannot reach the API. Start the server from the server folder, then open the client at http://127.0.0.1:4178.";
}

function apiDownStatusMessage(status: number): string {
  if (isProdClient && (status === 0 || status === 502 || status === 503 || status === 504)) {
    return HUB_UNAVAILABLE_MESSAGE;
  }
  if (status === 502 || status === 504) {
    return "The API is not reachable. Start MongoDB, then run npm run dev in the server folder.";
  }
  if (status === 503) {
    return "The API is temporarily unavailable. If you just started the server, wait a few seconds and try again.";
  }
  return "";
}

let refreshInFlight: Promise<boolean> | null = null;

async function refreshSessionToken(): Promise<boolean> {
  const existing = getToken();
  if (!existing) return false;
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const response = await fetch(apiUrl("/api/auth/refresh"), {
          method: "POST",
          headers: { Authorization: `Bearer ${existing}` },
        });
        if (!response.ok) return false;
        const data = (await response.json()) as { token?: string };
        if (!data.token) return false;
        setToken(data.token);
        return true;
      } catch {
        return false;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

function authHeaders(): Headers {
  const headers = new Headers();
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const viewAs = getViewAs();
  if (viewAs) headers.set("X-View-As", viewAs);
  return headers;
}

/** Authenticated binary download (recordings, exports). */
export async function fetchApiBlob(path: string): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), { method: "GET", headers: authHeaders() });
  } catch {
    throw new ApiError(0, isProdClient ? HUB_UNAVAILABLE_MESSAGE : "Cannot reach the API.");
  }
  if (response.status === 401 && !path.endsWith("/auth/login") && !path.endsWith("/auth/refresh")) {
    const refreshed = await refreshSessionToken();
    if (refreshed) return fetchApiBlob(path);
    setToken(null);
    setViewAs(null);
    if (!window.location.pathname.startsWith("/login")) window.location.assign("/login");
  }
  if (!response.ok) {
    const text = await response.text();
    let message = text.slice(0, 200);
    try {
      const data = JSON.parse(text) as { error?: string; message?: string };
      message = data.error || data.message || message;
    } catch {
      /* plain text error */
    }
    throw new ApiError(response.status, message || "Download failed.");
  }
  return response.blob();
}

function authHeaderRecord(): Record<string, string> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const viewAs = getViewAs();
  if (viewAs) headers["X-View-As"] = viewAs;
  return headers;
}

export async function apiFormData<T>(path: string, formData: FormData): Promise<T> {
  const response = await fetch(apiUrl(path), { method: "POST", body: formData, headers: authHeaders() });
  const text = await response.text();
  let data: { error?: string } = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new ApiError(response.status, "Upload failed — unexpected server response.");
    }
  }
  if (!response.ok) {
    throw new ApiError(response.status, data.error || "Upload failed.");
  }
  return JSON.parse(text) as T;
}

export type ImportJobPollState = {
  id: string;
  kind: "preview" | "commit";
  phase: string;
  message: string;
  current?: number;
  total?: number;
  report?: unknown;
  error?: string;
  failedStep?: string;
};

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

export async function requestImportJobCancel(jobId: string) {
  await api(`/api/training/import/jobs/${jobId}/cancel`, { method: "POST" });
}

export async function pollImportJob<T>(
  jobId: string,
  onJobUpdate?: (job: ImportJobPollState) => void,
  opts?: { signal?: AbortSignal },
): Promise<T> {
  for (;;) {
    if (opts?.signal?.aborted) {
      throw new ApiError(499, "Import cancelled", { cancelled: true });
    }
    const job = await api<ImportJobPollState & { report?: T }>(`/api/training/import/jobs/${jobId}`);
    onJobUpdate?.(job);
    if (job.phase === "done" && job.report !== undefined) return job.report;
    if (job.phase === "cancelled") {
      throw new ApiError(499, "Import cancelled", { cancelled: true, failedStep: job.failedStep });
    }
    if (job.phase === "error") {
      throw new ApiError(400, job.error || job.message || "Import failed", { failedStep: job.failedStep, report: job.report });
    }
    await sleep(1000);
  }
}

export type ImportUploadControl = {
  abortUpload?: () => void;
  jobId?: string;
};

export async function apiFormDataImport<T>(
  path: string,
  formData: FormData,
  opts?: {
    onUploadProgress?: (pct: number) => void;
    onJobUpdate?: (job: ImportJobPollState) => void;
    importControlRef?: { current: ImportUploadControl };
    signal?: AbortSignal;
  },
): Promise<T> {
  const urlObj = new URL(apiUrl(path));
  urlObj.searchParams.set("async", "1");
  const url = urlObj.toString();
  const result = await new Promise<{ status: number; body: unknown }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    if (opts?.importControlRef) {
      opts.importControlRef.current.abortUpload = () => xhr.abort();
    }
    xhr.open("POST", url);
    const headers = authHeaderRecord();
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && opts?.onUploadProgress) {
        opts.onUploadProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      let body: unknown = {};
      const text = xhr.responseText || "";
      if (text) {
        try {
          body = JSON.parse(text);
        } catch {
          reject(new ApiError(xhr.status, "Upload failed — unexpected server response."));
          return;
        }
      }
      resolve({ status: xhr.status, body });
    };
    xhr.onabort = () => reject(new ApiError(499, "Import cancelled", { cancelled: true }));
    xhr.onerror = () => reject(new ApiError(0, apiUnreachableMessage()));
    if (opts?.signal?.aborted) {
      xhr.abort();
      return;
    }
    opts?.signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(formData);
  });

  if (result.status === 202 && result.body && typeof result.body === "object" && "jobId" in result.body) {
    const jobId = String((result.body as { jobId: string }).jobId);
    if (opts?.importControlRef) opts.importControlRef.current.jobId = jobId;
    return pollImportJob<T>(jobId, opts?.onJobUpdate, { signal: opts?.signal });
  }
  if (result.status >= 200 && result.status < 300) return result.body as T;
  const err = result.body as { error?: string };
  throw new ApiError(result.status, err?.error || "Upload failed.");
}

export async function api<T>(path: string, options: RequestInit = {}, retried = false): Promise<T> {
  const headers = new Headers(options.headers);
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  if (options.body && !headers.has("Content-Type") && !isFormData) headers.set("Content-Type", "application/json");
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const viewAs = getViewAs();
  if (viewAs) headers.set("X-View-As", viewAs);
  let response: Response;
  try {
    response = await fetch(apiUrl(path), { ...options, headers });
  } catch {
    throw new ApiError(0, apiUnreachableMessage());
  }
  const text = await response.text();
  let data: { error?: string; message?: string } = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      const snippet = text.replace(/\s+/g, " ").trim().slice(0, 160);
      const downMsg = apiDownStatusMessage(response.status);
      if (downMsg) throw new ApiError(response.status, downMsg);
      throw new ApiError(
        response.status,
        snippet || "The server returned an unexpected response. Check that the API is running and MongoDB is up.",
      );
    }
  }
  if (response.status === 401 && !path.endsWith("/auth/login") && !path.endsWith("/auth/refresh")) {
    if (!retried && (await refreshSessionToken())) {
      return api<T>(path, options, true);
    }
    setToken(null);
    setViewAs(null);
    if (!window.location.pathname.startsWith("/login")) window.location.assign("/login");
  }
  if (!response.ok) {
    const { error: _e, message: _m, ...rest } = data as Record<string, unknown>;
    throw new ApiError(response.status, failureMessage(response.status, data, text), rest);
  }
  return data as T;
}

function failureMessage(status: number, data: { error?: string; message?: string }, rawText: string) {
  if (data.error) return data.error;
  if (data.message) return data.message;
  const downMsg = apiDownStatusMessage(status);
  if (downMsg) return downMsg;
  if (status === 502 || status === 504) {
    return "The API is not running. Start MongoDB, then run npm run dev in the server folder and wait for “API listening on http://127.0.0.1:4179”.";
  }
  if (status === 503) {
    return "The API is temporarily unavailable. If you just started the server, wait a few seconds and try again.";
  }
  if (status >= 500) {
    return "The API hit an error. Check the server terminal for MongoDB or startup errors, then try again.";
  }
  if (!rawText.trim()) {
    return "The request did not reach the API. Open http://127.0.0.1:4178 with the client dev server running, and the API on port 4179.";
  }
  return `Request failed (${status}). Confirm MongoDB is running and the server is up on port 4179.`;
}

export async function checkApiHealth(options?: { retries?: number; delayMs?: number }): Promise<{ ok: boolean; detail: string }> {
  const retries = options?.retries ?? 4;
  const delayMs = options?.delayMs ?? 750;
  let lastDetail = apiUnreachableMessage();

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(apiUrl("/api/health"));
      if (!response.ok) {
        const downMsg = apiDownStatusMessage(response.status);
        lastDetail = downMsg || `Health check failed (HTTP ${response.status}).`;
      } else {
        const data = (await response.json()) as { ok?: boolean };
        if (data.ok) return { ok: true, detail: "" };
        lastDetail = "API health check returned an unexpected response.";
      }
    } catch {
      lastDetail = apiUnreachableMessage();
    }
    if (attempt < retries) await new Promise((r) => setTimeout(r, delayMs));
  }
  return { ok: false, detail: lastDetail };
}

export async function download(path: string, filename: string) {
  const headers = new Headers();
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const viewAs = getViewAs();
  if (viewAs) headers.set("X-View-As", viewAs);
  const response = await fetch(apiUrl(path), { headers });
  if (!response.ok) {
    const text = await response.text();
    let message = "Download failed";
    if (text) {
      try {
        const data = JSON.parse(text) as { error?: string };
        if (data.error) message = data.error;
      } catch {
        /* ignore */
      }
    }
    throw new ApiError(response.status, message);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
