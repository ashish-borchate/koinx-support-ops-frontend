const PIN_KEY = "training-hub-sidebar-pinned";

/** Hub dock-style sidebar: hidden on all Training routes. */
export function isTrainingFocusPath(pathname: string) {
  return pathname === "/training" || pathname.startsWith("/training/");
}

/** @deprecated use isTrainingFocusPath */
export function isTrainingCourseFocusPath(pathname: string, _search = "") {
  return isTrainingFocusPath(pathname);
}

export function readTrainingHubSidebarPinned(): boolean {
  try {
    return localStorage.getItem(PIN_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeTrainingHubSidebarPinned(pinned: boolean) {
  try {
    localStorage.setItem(PIN_KEY, pinned ? "1" : "0");
  } catch {
    /* ignore */
  }
}

export { PIN_KEY as TRAINING_HUB_SIDEBAR_PIN_KEY };