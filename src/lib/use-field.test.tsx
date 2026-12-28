import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React, { useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useField } from "./field";
import { Form } from "./form";
import { useFormState } from "./form-state";
import { FieldState, Validation } from "./types";
import { createFieldState } from "./validation";

const required = (value: string) => (value ? undefined : "Required");

function HookInput({
  testId = "input",
  state,
  onChange,
  validation,
}: {
  testId?: string;
  state: FieldState<string>;
  onChange: (state: FieldState<string>) => void;
  validation?: Validation<string>;
}) {
  const {
    value,
    errorMessage,
    isDirty,
    isTouched,
    handleChange,
    handleBlur,
    focusRef,
  } = useField({
    state,
    onChange,
    validation,
    validationMode: "dirty",
  });

  return (
    <>
      <input
        data-testid={testId}
        value={value}
        ref={focusRef}
        onChange={(e) => handleChange(e.target.value)}
        onBlur={handleBlur}
        data-isdirty={isDirty}
        data-istouched={isTouched}
      />
      {errorMessage && <p data-testid={`${testId}-error`}>{errorMessage}</p>}
    </>
  );
}

function StatefulHookInput(props: {
  testId?: string;
  validation?: Validation<string>;
}) {
  const [state, setState] = useState(createFieldState(""));
  return <HookInput {...props} state={state} onChange={setState} />;
}

function SubmitButton() {
  const { canSubmit, isValid, isDirty } = useFormState();
  return (
    <button
      type="submit"
      data-cansubmit={canSubmit}
      data-isvalid={isValid}
      data-isdirty={isDirty}
    >
      Submit
    </button>
  );
}

describe("useField", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should update the owned state and validate on change", async () => {
    const user = userEvent.setup();
    render(<StatefulHookInput validation={{ onChange: required }} />);
    const input = screen.getByTestId("input");

    await user.type(input, "a");
    expect(input).toHaveValue("a");
    expect(input).toHaveAttribute("data-isdirty", "true");

    await user.clear(input);
    expect(screen.getByTestId("input-error")).toHaveTextContent("Required");
  });

  it("should mark the field touched on blur", async () => {
    const user = userEvent.setup();
    render(<StatefulHookInput />);
    const input = screen.getByTestId("input");

    await user.click(input);
    await user.tab();

    expect(input).toHaveAttribute("data-istouched", "true");
  });

  it("should take part in submit validation and focus the first error", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <Form onSubmit={onSubmit}>
        <StatefulHookInput testId="a" />
        <StatefulHookInput testId="b" validation={{ onSubmit: required }} />
        <SubmitButton />
      </Form>,
    );

    await user.click(screen.getByRole("button", { name: "Submit" }));

    await waitFor(() =>
      expect(screen.getByTestId("b-error")).toHaveTextContent("Required"),
    );
    expect(screen.getByTestId("b")).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.type(screen.getByTestId("b"), "x");
    await user.click(screen.getByRole("button", { name: "Submit" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });
});

describe("useFormState", () => {
  it("should return the aggregate state of the surrounding form", async () => {
    const user = userEvent.setup();
    render(
      <Form>
        <StatefulHookInput validation={{ onChange: required }} />
        <SubmitButton />
      </Form>,
    );
    const button = screen.getByRole("button", { name: "Submit" });

    expect(button).toHaveAttribute("data-cansubmit", "true");
    expect(button).toHaveAttribute("data-isdirty", "false");

    await user.type(screen.getByTestId("input"), "a");
    await waitFor(() => expect(button).toHaveAttribute("data-isdirty", "true"));

    await user.clear(screen.getByTestId("input"));
    await waitFor(() =>
      expect(button).toHaveAttribute("data-isvalid", "false"),
    );
    expect(button).toHaveAttribute("data-cansubmit", "false");
  });

  it("should return the empty aggregate state outside a form", () => {
    render(<SubmitButton />);
    const button = screen.getByRole("button", { name: "Submit" });

    expect(button).toHaveAttribute("data-cansubmit", "true");
    expect(button).toHaveAttribute("data-isvalid", "true");
  });
});

describe("stable handlers", () => {
  it("should keep handler identities stable across renders with inline props", async () => {
    const user = userEvent.setup();
    const seen = {
      handleChange: new Set<unknown>(),
      handleBlur: new Set<unknown>(),
      focusRef: new Set<unknown>(),
    };

    function Probe() {
      const [state, setState] = useState(createFieldState(""));
      const { value, handleChange, handleBlur, focusRef } = useField({
        state,
        // Inline props get a new identity on every render.
        onChange: (next) => setState(next),
        validation: { onChange: required },
        validationMode: "dirty",
      });
      useEffect(() => {
        seen.handleChange.add(handleChange);
        seen.handleBlur.add(handleBlur);
        seen.focusRef.add(focusRef);
      });
      return (
        <input
          data-testid="input"
          value={value}
          ref={focusRef}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={handleBlur}
        />
      );
    }

    render(<Probe />);
    const input = screen.getByTestId("input");
    await user.type(input, "abc");
    await user.tab();

    expect(input).toHaveValue("abc");
    expect(seen.handleChange.size).toBe(1);
    expect(seen.handleBlur.size).toBe(1);
    expect(seen.focusRef.size).toBe(1);
  });

  it("should use the latest validation after a re-render", async () => {
    const user = userEvent.setup();

    function Probe() {
      const [state, setState] = useState(createFieldState(""));
      const [max, setMax] = useState(5);
      const { value, errorMessage, handleChange } = useField({
        state,
        onChange: setState,
        validation: {
          onChange: (v: string) => (v.length > max ? "Too long" : undefined),
        },
        validationMode: "dirty",
      });
      return (
        <>
          <input
            data-testid="input"
            value={value}
            onChange={(e) => handleChange(e.target.value)}
          />
          <button type="button" onClick={() => setMax(1)}>
            Lower max
          </button>
          {errorMessage && <p data-testid="error">{errorMessage}</p>}
        </>
      );
    }

    render(<Probe />);
    await user.type(screen.getByTestId("input"), "ab");
    expect(screen.queryByTestId("error")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Lower max" }));
    await user.type(screen.getByTestId("input"), "c");

    expect(screen.getByTestId("error")).toHaveTextContent("Too long");
  });

  it("should not re-render a memoized sibling field when another field changes", async () => {
    const user = userEvent.setup();
    const renders = { a: 0, b: 0 };

    const MemoInput = React.memo(function MemoInput({
      testId,
      state,
      onChange,
    }: {
      testId: "a" | "b";
      state: FieldState<string>;
      onChange: (state: FieldState<string>) => void;
    }) {
      const { value, handleChange, handleBlur, focusRef } = useField({
        state,
        onChange,
      });
      // Runs after every render of this component.
      useEffect(() => {
        renders[testId]++;
      });
      return (
        <input
          data-testid={testId}
          value={value}
          ref={focusRef}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={handleBlur}
        />
      );
    });

    function TwoFields() {
      const [form, setForm] = useState({
        a: createFieldState(""),
        b: createFieldState(""),
      });
      const setA = React.useCallback(
        (a: FieldState<string>) => setForm((prev) => ({ ...prev, a })),
        [],
      );
      const setB = React.useCallback(
        (b: FieldState<string>) => setForm((prev) => ({ ...prev, b })),
        [],
      );
      return (
        <Form>
          <MemoInput testId="a" state={form.a} onChange={setA} />
          <MemoInput testId="b" state={form.b} onChange={setB} />
        </Form>
      );
    }

    render(<TwoFields />);
    const rendersOfB = renders.b;

    await user.type(screen.getByTestId("a"), "hello");

    expect(screen.getByTestId("a")).toHaveValue("hello");
    expect(renders.a).toBeGreaterThan(1);
    expect(renders.b).toBe(rendersOfB);
  });

  describe("several updates in one event", () => {
    function renderField({
      accept = () => true,
      ...options
    }: {
      accept?: (state: FieldState<string>) => boolean;
      validation?: Validation<string>;
    } = {}) {
      return renderHook(() => {
        const [state, setState] = useState(createFieldState("old"));
        return useField({
          state,
          onChange: (next) => {
            if (accept(next)) {
              setState(next);
            }
          },
          ...options,
        });
      });
    }

    it("should keep the value when a change is followed by a blur", async () => {
      const { result } = renderField();

      await act(async () => {
        result.current.handleChange("new");
        result.current.handleBlur();
      });

      expect(result.current).toMatchObject({
        value: "new",
        isDirty: true,
        isTouched: true,
      });
    });

    it("should stay touched when a blur is followed by a change", async () => {
      const { result } = renderField();

      await act(async () => {
        result.current.handleBlur();
        result.current.handleChange("new");
      });

      expect(result.current).toMatchObject({
        value: "new",
        isDirty: true,
        isTouched: true,
      });
    });

    it("should validate the new value on blur", async () => {
      const onChange = vi.fn(required);
      const onChangeAsync = vi.fn(async () => "Taken");
      const { result } = renderField({
        validation: { onChange, onChangeAsync },
      });

      await act(async () => {
        result.current.handleChange("new");
        result.current.handleBlur();
      });

      expect(onChange).toHaveBeenCalledExactlyOnceWith("new");
      expect(onChangeAsync).toHaveBeenCalledExactlyOnceWith("new");
      expect(result.current).toMatchObject({
        value: "new",
        errorMessage: "Taken",
        isTouched: true,
        isValid: false,
        isValidating: false,
      });
    });

    it("should drop an update that the parent ignored", async () => {
      const { result } = renderField({
        accept: (next) => next.value !== "rejected",
      });

      await act(async () => result.current.handleChange("rejected"));
      await act(async () => result.current.handleBlur());

      expect(result.current).toMatchObject({
        value: "old",
        isDirty: false,
        isTouched: true,
      });
    });
  });
});
