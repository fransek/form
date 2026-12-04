const SCROLLABLE_OVERFLOW = new Set(["auto", "scroll", "overlay"]);

/**
 * Returns the nearest ancestor of `element` that scrolls vertically, or `null`
 * when the element is only scrolled by the window.
 */
function getScrollParent(element: HTMLElement): HTMLElement | null {
  let parent = element.parentElement;
  while (parent && parent !== document.body) {
    const { overflowY } = getComputedStyle(parent);
    if (
      SCROLLABLE_OVERFLOW.has(overflowY) &&
      parent.scrollHeight > parent.clientHeight
    ) {
      return parent;
    }
    parent = parent.parentElement;
  }
  return null;
}

/**
 * Scrolls `element` so that it sits `scrollOffset` pixels below the top of its
 * nearest scroll container (e.g. a modal or scrollable panel), or of the
 * window when it has none.
 */
function scrollToElement(element: HTMLElement, scrollOffset: number) {
  const rect = element.getBoundingClientRect();
  const scrollParent = getScrollParent(element);

  if (scrollParent) {
    const parentRect = scrollParent.getBoundingClientRect();
    scrollParent.scrollTop += rect.top - parentRect.top - scrollOffset;
    return;
  }

  window.scrollTo({
    top: rect.top + window.scrollY - scrollOffset,
  });
}

export function focusFirstError(
  results: {
    isValid: boolean;
    element: HTMLElement | null;
  }[],
  scrollOffset: number,
) {
  const firstInvalidField = results
    .filter((field) => !field.isValid && field.element)
    .map((field) => field.element!)
    .sort((a, b) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_PRECEDING ? 1 : -1,
    )
    .at(0);

  if (!firstInvalidField) {
    return;
  }

  // Scroll manually so `scrollOffset` is respected (e.g. for sticky headers),
  // instead of letting the browser scroll the element to the edge.
  firstInvalidField.focus({ preventScroll: true });
  scrollToElement(firstInvalidField, scrollOffset);
}
