const PIN_KEY = "training-hub-sidebar-pinned";

export function isTrainingCourseFocusPath(pathname: string, search = "") {
  if (/^\/training\/courses\/[^/]+/.test(pathname)) return true;
  if (/^\/training\/quizzes\/[^/]+/.test(pathname) && !pathname.endsWith("/edit")) {
    const course = new URLSearchParams(search).get("course");
    return Boolean(course);
  }
  return false;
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