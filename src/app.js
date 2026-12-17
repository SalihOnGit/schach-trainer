// Gemeinsamer App-Zustand und Ereignisse zwischen den Ansichten.
export const events = new EventTarget();
export const emit = (name, detail) => events.dispatchEvent(new CustomEvent(name, { detail }));
export const on = (name, fn) => {
  events.addEventListener(name, fn);
  return () => events.removeEventListener(name, fn);
};

export function navigate(hash) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}
