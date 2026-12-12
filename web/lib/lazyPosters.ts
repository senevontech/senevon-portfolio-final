/*
 * Video posters (the stills shown before a clip plays) load only once their card is within
 * `margin` of the screen. A <video poster> downloads as soon as the page loads, wherever the
 * card is: three sections of video cards meant 32 images (~800 KB) on every visit, most of
 * them many screens away. Cards carry the URL in data-poster instead; this sets it in time.
 * Returns a function that stops watching.
 */
export function lazyPosters(root: Element, margin = "150% 0px"): () => void {
  const videos = [...root.querySelectorAll<HTMLVideoElement>("video[data-poster]")];
  const show = (v: HTMLVideoElement) => {
    if (!v.getAttribute("poster")) v.setAttribute("poster", v.dataset.poster!);
  };
  if (typeof IntersectionObserver !== "function") {
    videos.forEach(show);
    return () => {};
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        show(e.target as HTMLVideoElement);
        io.unobserve(e.target);
      }
    },
    { rootMargin: margin }
  );
  videos.forEach((v) => io.observe(v));
  return () => io.disconnect();
}
