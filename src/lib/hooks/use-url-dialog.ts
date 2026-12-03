"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * URL-backed dialog state for simple admin add/edit flows. Opening pushes one
 * history entry; closing replaces it; reload/Back reopen or close the dialog.
 * The URL write is deferred so the dialog paints immediately.
 */
export function useUrlDialog(param: string) {
  const [value, setValue] = useState<string | null>(null);
  const initialized = useRef(false);
  const openedByUser = useRef(false);
  const writeSeq = useRef(0);

  const syncFromUrl = useCallback(() => {
    const next = new URLSearchParams(window.location.search).get(param);
    setValue(next);
  }, [param]);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    const raf = window.requestAnimationFrame(() => {
      if (!openedByUser.current) syncFromUrl();
    });
    const onPop = () => syncFromUrl();
    window.addEventListener("popstate", onPop);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("popstate", onPop);
    };
  }, [syncFromUrl]);

  const writeUrl = useCallback(
    (next: string | null, mode: "push" | "replace", delay = 0) => {
      const seq = ++writeSeq.current;
      const run = () => {
        if (seq !== writeSeq.current) return;
        const params = new URLSearchParams(window.location.search);
        if (next) params.set(param, next);
        else params.delete(param);
        const qs = params.toString();
        const url = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
        if (mode === "push") window.history.pushState({}, "", url);
        else window.history.replaceState({}, "", url);
      };
      if (delay > 0) window.setTimeout(run, delay);
      else run();
    },
    [param],
  );

  const open = useCallback(
    (next: string) => {
      openedByUser.current = true;
      setValue(next);
      // Paint the local shell first; the history entry can wait a beat.
      writeUrl(next, "push", 50);
    },
    [writeUrl],
  );

  const close = useCallback(() => {
    setValue(null);
    writeUrl(null, "replace");
  }, [writeUrl]);

  return { value, open, close, setValue };
}


