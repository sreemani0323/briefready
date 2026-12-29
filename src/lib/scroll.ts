/**
 * Scrolls to the copy of an element that is on screen. After a brief is saved, Next.js
 * keeps the page before it hidden, so the same section can exist twice.
 */
export function scrollToVisible(selector: string, options?: ScrollIntoViewOptions) {
  [...document.querySelectorAll(selector)].find((e) => e.checkVisibility())?.scrollIntoView(options);
}
