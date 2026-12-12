/*
 * Calls `onChange` (at most once a frame) when the given elements or the page change size.
 * window "resize" alone misses some changes that move scroll-driven layouts, e.g. the
 * scrollbar returning after the splash curtain unlocks scrolling, or content above a
 * section growing as fonts and images arrive.
 *
 * Phones: their toolbars slide in and out while scrolling, resizing the window's height by
 * a few dozen pixels each time. Layouts here are sized in svh (which ignores the toolbars),
 * so those resizes change nothing worth re-measuring, and re-measuring every section on each
 * one makes scrolling stutter. Window resizes that only change the height by less than
 * TOOLBAR_PX are ignored; width changes and real height changes (rotation) still count.
 */
const TOOLBAR_PX = 160;

export function watchLayout(elements: Element[], onChange: () => void) {
  let raf = 0;
  let w = window.innerWidth;
  let h = window.innerHeight;
  const queue = () => {
    if (!raf) {
      raf = requestAnimationFrame(() => {
        raf = 0;
        w = window.innerWidth;
        h = window.innerHeight;
        onChange();
      });
    }
  };
  const onWindow = () => {
    if (window.innerWidth === w && Math.abs(window.innerHeight - h) < TOOLBAR_PX) return;
    queue();
  };
  // element boxes: a toolbar resize doesn't change svh-sized boxes, so these stay quiet then
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(queue) : null;
  elements.forEach((el) => ro?.observe(el));
  ro?.observe(document.body);
  window.addEventListener("resize", onWindow);
  return () => {
    ro?.disconnect();
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", onWindow);
  };
}
