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

  firstInvalidField.focus();
  const rect = firstInvalidField.getBoundingClientRect();
  window.scrollTo({
    top: rect.top + window.scrollY - scrollOffset,
  });
}
