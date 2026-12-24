import { useEffect, useState, type RefObject } from 'react';

/** After a failed save, takes the user to the first field to fix (on a phone it may be off screen). */
export function useFocusError(formRef: RefObject<HTMLElement | null>) {
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!attempt) return;
    const target = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
    if (!target) return;
    (target.querySelector<HTMLElement>('[role="spinbutton"]') ?? target).focus({ preventScroll: true }); // date field: focus the day
    target.scrollIntoView({ block: 'center' });
  }, [attempt, formRef]);
  return () => setAttempt((n) => n + 1);
}
