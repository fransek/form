import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React, { useState } from "react";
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
