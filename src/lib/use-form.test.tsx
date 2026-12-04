import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Field } from "./field";
import { Form } from "./form";
import { FormProps, Validation } from "./types";
import { useForm } from "./use-form";
import { createFieldState } from "./validation";

const required = (value: string) => (value ? undefined : "Required");

function TestInput({
  testId,
  validation,
}: {
  testId: string;
  validation?: Validation<string>;
}) {
  const [state, setState] = useState(createFieldState(""));
  return (
    <Field state={state} onChange={setState} validation={validation}>
      {({ value, handleChange, handleBlur, focusRef, errorMessage }) => (
        <input
          data-testid={testId}
          value={value}
          ref={focusRef}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={handleBlur}
          data-errormessage={errorMessage}
        />
      )}
    </Field>
  );
}

function ValidateButton({ onResult }: { onResult: (valid: boolean) => void }) {
  const { validate } = useForm();
  return (
    <button type="button" onClick={async () => onResult(await validate())}>
      Validate
    </button>
  );
}

function renderForm(children: React.ReactNode, props: Partial<FormProps> = {}) {
  const user = userEvent.setup();
  const onResult = vi.fn();
  const onSubmit = vi.fn();
  render(
    <Form onSubmit={onSubmit} {...props}>
      {children}
      <ValidateButton onResult={onResult} />
    </Form>,
  );
  const clickValidate = () =>
    user.click(screen.getByRole("button", { name: "Validate" }));
  return { user, onResult, onSubmit, clickValidate };
}

describe("useForm().validate", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should show errors, focus the first invalid field and resolve false", async () => {
    const { onResult, onSubmit, clickValidate } = renderForm(
      <>
        <TestInput testId="a" />
        <TestInput testId="b" validation={{ onSubmit: required }} />
        <TestInput testId="c" validation={{ onSubmit: required }} />
      </>,
    );

    await clickValidate();

    await waitFor(() => expect(onResult).toHaveBeenCalledWith(false));
    expect(screen.getByTestId("b")).toHaveAttribute(
      "data-errormessage",
      "Required",
    );
    expect(screen.getByTestId("c")).toHaveAttribute(
      "data-errormessage",
      "Required",
    );
    expect(screen.getByTestId("b")).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("should resolve true when every field is valid without submitting", async () => {
    const { user, onResult, onSubmit, clickValidate } = renderForm(
      <TestInput testId="a" validation={{ onSubmit: required }} />,
    );

    await user.type(screen.getByTestId("a"), "x");
    await clickValidate();

    await waitFor(() => expect(onResult).toHaveBeenCalledWith(true));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("should run async validators", async () => {
    const asyncRequired = vi.fn(async (value: string) =>
      value ? undefined : "Required async",
    );
    const { onResult, clickValidate } = renderForm(
      <TestInput testId="a" validation={{ onSubmitAsync: asyncRequired }} />,
    );

    await clickValidate();

    await waitFor(() => expect(onResult).toHaveBeenCalledWith(false));
    expect(asyncRequired).toHaveBeenCalled();
    expect(screen.getByTestId("a")).toHaveAttribute(
      "data-errormessage",
      "Required async",
    );
  });

  it("should not focus when focusFirstError is false", async () => {
    const { onResult, clickValidate } = renderForm(
      <TestInput testId="a" validation={{ onSubmit: required }} />,
      { focusFirstError: false },
    );

    await clickValidate();

    await waitFor(() => expect(onResult).toHaveBeenCalledWith(false));
    expect(screen.getByTestId("a")).not.toHaveFocus();
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it("should only validate mounted fields, e.g. the current wizard step", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    function Wizard() {
      const [step, setStep] = useState(0);
      const { validate } = useForm();
      return (
        <>
          {step === 0 && (
            <TestInput testId="name" validation={{ onSubmit: required }} />
          )}
          {step === 1 && (
            <TestInput testId="email" validation={{ onSubmit: required }} />
          )}
          {step === 0 ? (
            <button
              type="button"
              onClick={async () => {
                if (await validate()) setStep(1);
              }}
            >
              Next
            </button>
          ) : (
            <button type="submit">Finish</button>
          )}
        </>
      );
    }

    render(
      <Form onSubmit={onSubmit}>
        <Wizard />
      </Form>,
    );

    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() =>
      expect(screen.getByTestId("name")).toHaveAttribute(
        "data-errormessage",
        "Required",
      ),
    );

    await user.type(screen.getByTestId("name"), "Ada");
    await user.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() => expect(screen.getByTestId("email")).toBeVisible());
    expect(screen.queryByTestId("name")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Finish" }));
    await waitFor(() =>
      expect(screen.getByTestId("email")).toHaveAttribute(
        "data-errormessage",
        "Required",
      ),
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("should resolve false without validating while a submit is in progress", async () => {
    let finishSubmit!: () => void;
    const onSubmitField = vi.fn(() => undefined);
    const { user, onResult, clickValidate } = renderForm(
      <>
        <TestInput testId="a" validation={{ onSubmit: onSubmitField }} />
        <button type="submit">Submit</button>
      </>,
      {
        onSubmit: () =>
          new Promise<void>((resolve) => {
            finishSubmit = resolve;
          }),
      },
    );

    await user.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(finishSubmit).toBeDefined());
    const callsAfterSubmit = onSubmitField.mock.calls.length;

    await clickValidate();

    await waitFor(() => expect(onResult).toHaveBeenCalledWith(false));
    expect(onSubmitField).toHaveBeenCalledTimes(callsAfterSubmit);
    finishSubmit();
  });

  it("should resolve true outside a form", async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    render(<ValidateButton onResult={onResult} />);

    await user.click(screen.getByRole("button", { name: "Validate" }));

    await waitFor(() => expect(onResult).toHaveBeenCalledWith(true));
  });
});
