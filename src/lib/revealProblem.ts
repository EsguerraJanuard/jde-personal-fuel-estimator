/**
 * Anything inside a <form> that signals a problem after a failed Calculate / Compare:
 * invalid fields, alert boxes and inline error messages (which all use the text-danger class).
 */
const FORM_PROBLEM_SELECTOR =
  'form [aria-invalid="true"], form [role="alert"], form .text-danger';

/** id of the fuel price input, shown when no price has been saved yet. */
const FUEL_PRICE_INPUT_ID = "fuel-price";

function isFormField(element: HTMLElement): boolean {
  return (
    element instanceof HTMLInputElement ||
    element instanceof HTMLSelectElement ||
    element instanceof HTMLTextAreaElement
  );
}

/**
 * Finds the first problem on the page: the fuel price box when no price is saved yet,
 * otherwise the first invalid field or error message in page order.
 */
export function findFirstProblem(priceMissing: boolean): HTMLElement | null {
  if (priceMissing) {
    const priceInput = document.getElementById(FUEL_PRICE_INPUT_ID);
    if (priceInput) {
      return priceInput;
    }
  }
  return document.querySelector<HTMLElement>(FORM_PROBLEM_SELECTOR);
}

/**
 * Scrolls the first problem into view (and focuses it when it is a field) after a failed
 * Calculate / Compare. Call it right after the failed attempt; it waits for the new error
 * messages to be drawn first.
 */
export function revealFirstProblem(priceMissing: boolean): void {
  if (typeof window === "undefined") {
    return;
  }

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      const target = findFirstProblem(priceMissing);
      if (!target) {
        return;
      }

      if (isFormField(target)) {
        target.focus({ preventScroll: true });
      }

      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      target.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "center",
      });
    });
  });
}
