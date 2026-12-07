import { useSyncExternalStore } from "react";
import { chime } from "./sound";

/**
 * Opt-in alerts for the countries on "my desk": a notification from this
 * device's own browser when a pinned market makes a marked move. Off until
 * the reader turns it on; the choice and what has already been announced are
 * kept on this device only. There is no push server, so alerts arrive while
 * Bosley is open (a tab, or the installed app), not while it is closed.
 */
const KEY = "bosley:alerts";
const SEEN = "bosley:alerts:seen";
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l));
const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const put = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* private mode */
  }
};

export const alertsSupported = () => typeof window !== "undefined" && "Notification" in window;
const isOn = () => alertsSupported() && get(KEY) === "on" && Notification.permission === "granted";

export function useAlerts() {
  const on = useSyncExternalStore(subscribe, isOn, () => false);
  const toggle = async () => {
    if (on) put(KEY, "off");
    else if ((await Notification.requestPermission()) === "granted") put(KEY, "on");
    listeners.forEach((l) => l());
  };
  return { on, toggle, blocked: alertsSupported() && Notification.permission === "denied" };
}

/** Announce something once per device: `id` is remembered so it is never repeated. */
export function announceOnce(id: string, title: string, body: string, url: string) {
  if (!isOn()) return;
  let seen: string[] = [];
  try {
    seen = JSON.parse(get(SEEN) ?? "[]") as string[];
  } catch {
    /* start again */
  }
  if (seen.includes(id)) return;
  put(SEEN, JSON.stringify([...seen, id].slice(-200)));
  try {
    const n = new Notification(title, { body, icon: "/favicon-192.png", tag: id });
    chime(880);
    n.onclick = () => {
      window.focus();
      location.assign(url);
    };
  } catch {
    // some phones only allow notifications from a background worker, which this site does not run
  }
}
