/** Takes the focus to the title of a screen that has just opened, so a screen reader announces it. The title needs tabIndex={-1}. */
export function focusTitle(title: HTMLElement | null) {
  window.scrollTo(0, 0);
  title?.focus({ preventScroll: true });
}
