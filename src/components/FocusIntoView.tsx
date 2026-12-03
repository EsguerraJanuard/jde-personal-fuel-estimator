"use client";

import { useEffect } from "react";

const FIELD_SELECTOR = "input, select, textarea";
/** Wait for the phone keyboard animation to finish before measuring. */
const KEYBOARD_SETTLE_MS = 350;
/** Space at the bottom taken by the sticky Calculate button and the bottom bar. */
const BOTTOM_RESERVE_PX = 140;
const TOP_MARGIN_PX = 8;

/**
 * When you tap a box, makes sure it is not hidden behind the keyboard, the sticky Calculate
 * button or the bottom bar. Does nothing if the box is already comfortably visible.
 */
export function FocusIntoView() {
  useEffect(() => {
    let timer: number | undefined;

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || !target.matches(FIELD_SELECTOR)) {
        return;
      }
      // The presets sheet scrolls inside itself.
      if (target.closest("dialog")) {
        return;
      }

      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (document.activeElement !== target) {
          return;
        }

        const viewport = window.visualViewport;
        const viewTop = viewport ? viewport.offsetTop : 0;
        const viewBottom = viewport
          ? viewport.offsetTop + viewport.height
          : window.innerHeight;
        const rect = target.getBoundingClientRect();
        const covered =
          rect.top < viewTop + TOP_MARGIN_PX ||
          rect.bottom > viewBottom - BOTTOM_RESERVE_PX;
        if (!covered) {
          return;
        }

        const reduceMotion = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        target.scrollIntoView({
          behavior: reduceMotion ? "auto" : "smooth",
          block: "center",
        });
      }, KEYBOARD_SETTLE_MS);
    };

    document.addEventListener("focusin", onFocusIn);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, []);

  return null;
}
