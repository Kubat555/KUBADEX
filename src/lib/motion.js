/** Whether the page must not scroll or move by itself: "Motion: less" in Settings, or the system says so and Settings do not object. */
export function prefersLessMotion() {
  const { motion } = document.documentElement.dataset
  return motion ? motion === 'reduce' : (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
}
