/*
 * Calls `onChange` (at most once a frame) when the given elements or the page change size.
 * window "resize" alone misses some changes that move scroll-driven layouts, e.g. the
 * scrollbar returning after the splash curtain unlocks scrolling, or content above a
 * section growing as fonts and images arrive.
 */
export function watchLayout(elements: Element[], onChange: () => void) {
  let raf = 0;
  const queue = () => {
    if (!raf) {
      raf = requestAnimationFrame(() => {
        raf = 0;
        onChange();
      });
    }
  };
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(queue) : null;
  elements.forEach((el) => ro?.observe(el));
  ro?.observe(document.body);
  window.addEventListener("resize", queue);
  return () => {
    ro?.disconnect();
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", queue);
  };
}
