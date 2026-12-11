/*
 * Load progress for the splash curtain. Parts of the page register a task with a weight
 * and report 0..1 as they load; the curtain shows the weighted total.
 */

type Task = { weight: number; done: number };

const tasks = new Map<string, Task>();
const listeners = new Set<(p: number) => void>();

export function loadProgress() {
  let total = 0;
  let done = 0;
  tasks.forEach((t) => {
    total += t.weight;
    done += t.weight * t.done;
  });
  return total > 0 ? done / total : 0;
}

const emit = () => {
  const p = loadProgress();
  listeners.forEach((l) => l(p));
};

/** Registers a task; returns a reporter taking 0..1 (progress never goes backwards). */
export function trackLoad(id: string, weight: number) {
  if (!tasks.has(id)) tasks.set(id, { weight, done: 0 });
  emit();
  return (fraction: number) => {
    const t = tasks.get(id);
    if (!t) return;
    const f = Math.min(1, Math.max(t.done, fraction));
    if (f === t.done) return;
    t.done = f;
    emit();
  };
}

export function onLoadProgress(listener: (p: number) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
