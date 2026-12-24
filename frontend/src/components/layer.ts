import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

let goingBackSince = -Infinity;
window.addEventListener('popstate', () => { goingBackSince = -Infinity; });

/** Runs "go" (a navigate(-n)), unless another one is still on its way: together they would skip a screen. It expires by itself, in case the browser never answers. */
export function goBack(go: () => void) {
  if (performance.now() - goingBackSince < 1000) return;
  goingBackSince = performance.now();
  go();
}

/**
 * A dialog with its own step in the history, so the phone's Back button closes only the dialog.
 * "data" is what it was opened with, or null while closed. Call show() only from a tap: browsers skip steps added without one.
 */
export function useLayer<T>() {
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  const [layer, setLayer] = useState<{ id: number; data: T } | null>(null);
  return {
    data: layer && state?.layer === layer.id ? layer.data : null,
    show: (data: T) => {
      if (window.history.state?.usr?.layer !== state?.layer) return; // second tap, before the dialog was drawn
      const id = Date.now(); // tells this step from one left behind by a page reload
      setLayer({ id, data });
      navigate(pathname + search, { state: { ...state, layer: id, layers: (state?.layers ?? 0) + 1 } });
    },
    /** Safe to call late: does not go back if the Back button already closed this dialog. */
    hide: () => {
      setLayer((current) => (current?.id === layer?.id ? null : current));
      if (layer && window.history.state?.usr?.layer === layer.id) goBack(() => navigate(-1));
    },
  };
}
