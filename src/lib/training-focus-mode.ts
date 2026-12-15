const PIN_KEY = "training-hub-sidebar-pinned";
const LEGACY_PIN_KEYS = ["training-hub-sidebar-pinned", "training-hub-sidebar-open", "training-focus-sidebar"];

/** Hub dock-style sidebar: hidden on all Training routes. */
export function isTrainingFocusPath(pathname: string) {
  return pathname === "/training" || pathname.startsWith("/training/");
}

/** @deprecated use isTrainingFocusPath */
export function isTrainingCourseFocusPath(pathname: string, _search = "") {
  return isTrainingFocusPath(pathname);
}

/** Clear older focus-mode preference keys; training hub sidebar is hover-only (always unpinned). */
export function clearLegacyTrainingHubSidebarStorage() {
  try {
    for (const key of LEGACY_PIN_KEYS) {
      localStorage.removeItem(key);
    }
    localStorage.removeItem(PIN_KEY);
  } catch {
    /* ignore */
  }
}

export function readTrainingHubSidebarPinned(): boolean {
  return false;
}

export function writeTrainingHubSidebarPinned(_pinned: boolean) {
  try {
    localStorage.removeItem(PIN_KEY);
  } catch {
    /* ignore */
  }
}

export { PIN_KEY as TRAINING_HUB_SIDEBAR_PIN_KEY };