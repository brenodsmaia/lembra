import { useEffect } from 'react';

/** Takes the focus to the title of a screen that has just opened, so a screen reader announces it. The title needs tabIndex={-1}. */
export function focusTitle(title: HTMLElement | null) {
  const inDialog = !!title?.closest('[role="dialog"]'); // the page underneath keeps its place
  if (!inDialog) window.scrollTo(0, 0);
  title?.focus({ preventScroll: !inDialog });
}

/** Name of the browser tab while a public page is open. */
export function useTabTitle(name: string) {
  useEffect(() => {
    const previous = document.title;
    document.title = `${name} | Lembra`;
    return () => { document.title = previous; };
  }, [name]);
}
