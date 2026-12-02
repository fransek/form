import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { focusFirstError } from "./focus-first-error";

function mockRect(element: HTMLElement, top: number) {
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
    top,
  } as DOMRect);
}

function makeScrollable(
  element: HTMLElement,
  { scrollHeight = 1000, clientHeight = 200 } = {},
) {
  element.style.overflowY = "auto";
  Object.defineProperty(element, "scrollHeight", { value: scrollHeight });
  Object.defineProperty(element, "clientHeight", { value: clientHeight });
}

describe("focusFirstError", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("should focus the first invalid element without native scrolling", () => {
    const input = document.createElement("input");
    document.body.append(input);
    const focus = vi.spyOn(input, "focus");

    focusFirstError([{ isValid: false, element: input }], 100);

    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(input).toHaveFocus();
  });

  it("should scroll the window when the element has no scroll container", () => {
    const input = document.createElement("input");
    document.body.append(input);
    mockRect(input, 500);

    focusFirstError([{ isValid: false, element: input }], 100);

    expect(window.scrollTo).toHaveBeenCalledWith({
      top: 500 + window.scrollY - 100,
    });
  });

  it("should scroll the nearest scroll container instead of the window", () => {
    const container = document.createElement("div");
    const wrapper = document.createElement("div");
    const input = document.createElement("input");
    wrapper.append(input);
    container.append(wrapper);
    document.body.append(container);
    makeScrollable(container);
    container.scrollTop = 50;
    mockRect(container, 200);
    mockRect(input, 600);

    focusFirstError([{ isValid: false, element: input }], 100);

    // 50 + (600 - 200) - 100
    expect(container.scrollTop).toBe(350);
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it("should ignore overflowing ancestors that cannot scroll", () => {
    const container = document.createElement("div");
    const input = document.createElement("input");
    container.append(input);
    document.body.append(container);
    makeScrollable(container, { scrollHeight: 200, clientHeight: 200 });
    mockRect(input, 300);

    focusFirstError([{ isValid: false, element: input }], 0);

    expect(window.scrollTo).toHaveBeenCalled();
  });

  it("should do nothing when every field is valid", () => {
    const input = document.createElement("input");
    document.body.append(input);

    focusFirstError([{ isValid: true, element: input }], 100);

    expect(input).not.toHaveFocus();
    expect(window.scrollTo).not.toHaveBeenCalled();
  });
});
