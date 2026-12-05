import { useEffect } from "react";
import { useLocation } from "react-router-dom";
export function useRecordFocus(ready: boolean) {
  const location = useLocation();
  useEffect(() => {
    if (!ready) return;
    const query = new URLSearchParams(location.search);
    const pair = ["record", "receipt", "refund"]
      .map((key) => [key, query.get(key)])
      .find(([, value]) => value && /^\d+$/.test(value));
    if (!pair) return;
    const frame = requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(
        `[data-${pair[0]}-id="${pair[1]}"]`,
      );
      if (target) {
        target.scrollIntoView({ block: "center" });
        target.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [ready, location.search]);
}
