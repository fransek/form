import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Field } from "./field";
import { Form } from "./form";
import { FormProps, Validation } from "./types";
import { createFieldState } from "./validation";

const required = (value: string) => (value ? undefined : "Required");

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

function TestInput({
  name,
  testId = name ?? "input",
  validation,
  debounceMs = 10,
}: {
  name?: string;
  testId?: string;
  validation?: Validation<string>;
  debounceMs?: number;
}) {
  const [state, setState] = useState(createFieldState(""));
  return (
    <Field
      name={name}
      state={state}
      onChange={setState}
      validation={validation}
      validationMode="dirty"
      debounceMs={debounceMs}
    >
      {({
        value,
        handleChange,
        handleBlur,
        ref,
        errorMessage,
        isTouched,
        isValidating,
      }) => (
        <input
          data-testid={testId}
          value={value}
          ref={ref}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={handleBlur}
          data-errormessage={errorMessage}
          data-istouched={isTouched}
          data-isvalidating={isValidating}
        />
      )}
    </Field>
  );
}

function renderForm(
  props: Partial<FormProps>,
  children: React.ReactNode = <TestInput />,
) {
  const user = userEvent.setup();
  render(
    <Form {...props}>
      {children}
      <button type="submit">Submit</button>
    </Form>,
  );
  const submit = () =>
    user.click(screen.getByRole("button", { name: "Submit" }));
  return { user, submit };
}

describe("Form", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should call onSubmit with a default-prevented event when all fields are valid", async () => {
    const onSubmit = vi.fn();
    const onFieldSubmit = vi.fn(() => undefined);
    const { submit } = renderForm(
      { onSubmit },
      <>
        <TestInput name="a" validation={{ onSubmit: onFieldSubmit }} />
        <TestInput name="b" validation={{ onSubmit: onFieldSubmit }} />
      </>,
    );

    await submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onFieldSubmit).toHaveBeenCalledTimes(2);
    expect(onSubmit.mock.calls[0][0].event.defaultPrevented).toBe(true);
  });

  it("should not call onSubmit and should show errors when a field is invalid", async () => {
    const onSubmit = vi.fn();
    const { submit } = renderForm(
      { onSubmit },
      <>
        <TestInput name="a" />
        <TestInput name="b" validation={{ onSubmit: required }} />
      </>,
    );

    await submit();

    await waitFor(() =>
      expect(screen.getByTestId("b")).toHaveAttribute(
        "data-errormessage",
        "Required",
      ),
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("should focus the first invalid field in document order", async () => {
    const { submit } = renderForm(
      {},
      <>
        <TestInput name="a" />
        <TestInput name="b" validation={{ onSubmit: required }} />
        <TestInput name="c" validation={{ onSubmit: required }} />
      </>,
    );

    await submit();

    await waitFor(() => expect(screen.getByTestId("b")).toHaveFocus());
    expect(window.scrollTo).toHaveBeenCalled();
  });

  it("should not focus or scroll when focusFirstError is false", async () => {
    const { submit } = renderForm(
      { focusFirstError: false },
      <TestInput name="a" validation={{ onSubmit: required }} />,
    );

    await submit();

    await waitFor(() =>
      expect(screen.getByTestId("a")).toHaveAttribute(
        "data-errormessage",
        "Required",
      ),
    );
    expect(screen.getByTestId("a")).not.toHaveFocus();
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it("should show errors returned from onSubmit on fields with matching names", async () => {
    const { submit } = renderForm(
      {
        onSubmit: async () => ({
          errors: { b: "Taken", c: undefined, unknown: "Ignored" },
        }),
      },
      <>
        <TestInput name="a" />
        <TestInput name="b" />
        <TestInput name="c" />
        <TestInput testId="unnamed" />
      </>,
    );

    await submit();

    await waitFor(() =>
      expect(screen.getByTestId("b")).toHaveAttribute(
        "data-errormessage",
        "Taken",
      ),
    );
    expect(screen.getByTestId("b")).toHaveFocus();
    for (const id of ["a", "c", "unnamed"]) {
      expect(screen.getByTestId(id)).not.toHaveAttribute("data-errormessage");
    }
  });

  it("should clear a returned error when the field changes", async () => {
    const { user, submit } = renderForm(
      { onSubmit: () => ({ errors: { a: "Taken" } }) },
      <TestInput name="a" validation={{ onChange: required }} />,
    );
    const input = screen.getByTestId("a");
    await user.type(input, "x");

    await submit();
    await waitFor(() =>
      expect(input).toHaveAttribute("data-errormessage", "Taken"),
    );

    await user.type(input, "y");
    expect(input).not.toHaveAttribute("data-errormessage");
  });

  it("should not overwrite state reset inside onSubmit", async () => {
    function ResettingForm() {
      const [field, setField] = useState(createFieldState(""));
      return (
        <Form onSubmit={() => setField(createFieldState(""))}>
          <Field state={field} onChange={setField}>
            {({ value, handleChange, handleBlur, isTouched, isDirty }) => (
              <input
                data-testid="input"
                value={value}
                onChange={(e) => handleChange(e.target.value)}
                onBlur={handleBlur}
                data-istouched={isTouched}
                data-isdirty={isDirty}
              />
            )}
          </Field>
          <button type="submit">Submit</button>
        </Form>
      );
    }

    const user = userEvent.setup();
    render(<ResettingForm />);
    const input = screen.getByTestId("input");
    await user.type(input, "abc");
    await user.click(screen.getByRole("button", { name: "Submit" }));

    await waitFor(() => expect(input).toHaveValue(""));
    expect(input).toHaveAttribute("data-istouched", "false");
    expect(input).toHaveAttribute("data-isdirty", "false");
  });

  it("should ignore submits while a submit is in progress", async () => {
    const response = deferred<void>();
    const onSubmit = vi.fn(() => response.promise);
    const { submit } = renderForm({ onSubmit });

    await submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    await submit();
    response.resolve();
    await submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
  });

  it("should focus the current ref after a field's element remounts", async () => {
    function RemountingField() {
      const [state, setState] = useState(createFieldState(""));
      const [version, setVersion] = useState(0);
      return (
        <>
          <button type="button" onClick={() => setVersion((v) => v + 1)}>
            Remount
          </button>
          <Field
            state={state}
            onChange={setState}
            validation={{ onSubmit: required }}
          >
            {({ ref }) => (
              <input key={version} ref={ref} data-testid={`v${version}`} />
            )}
          </Field>
        </>
      );
    }

    const { user, submit } = renderForm({}, <RemountingField />);
    await user.click(screen.getByRole("button", { name: "Remount" }));
    await submit();

    await waitFor(() => expect(screen.getByTestId("v1")).toHaveFocus());
  });
});

describe("Form submit with in-flight validation", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should not revert values entered while failing submit validation is pending", async () => {
    const submitValidation = deferred<string>();
    const { user, submit } = renderForm(
      { focusFirstError: false },
      <TestInput
        validation={{ onSubmitAsync: () => submitValidation.promise }}
      />,
    );

    const input = screen.getByTestId("input");
    await user.type(input, "a");
    await submit();
    await user.type(input, "bc");

    submitValidation.resolve("Invalid");

    await waitFor(() => {
      expect(input).toHaveAttribute("data-errormessage", "Invalid");
    });
    expect(input).toHaveValue("abc");
  });

  it("should reset isValidating when submit supersedes an in-flight async validation", async () => {
    const changeValidation = deferred<undefined>();
    const onChangeAsync = vi.fn(() => changeValidation.promise);
    const { user, submit } = renderForm(
      { skipAsyncValidationOnSubmit: true },
      <TestInput validation={{ onChangeAsync }} />,
    );

    const input = screen.getByTestId("input");
    await user.type(input, "a");
    await waitFor(() => expect(onChangeAsync).toHaveBeenCalled());
    expect(input).toHaveAttribute("data-isvalidating", "true");

    await submit();
    changeValidation.resolve(undefined);

    await waitFor(() => {
      expect(input).toHaveAttribute("data-isvalidating", "false");
    });
  });

  it("should reset isValidating when submit runs before a debounced async validation", async () => {
    const onChangeAsync = vi.fn(async () => undefined);
    const { user, submit } = renderForm(
      { skipAsyncValidationOnSubmit: true },
      <TestInput validation={{ onChangeAsync }} debounceMs={10_000} />,
    );

    const input = screen.getByTestId("input");
    await user.type(input, "a");
    expect(input).toHaveAttribute("data-isvalidating", "true");

    await submit();

    await waitFor(() => {
      expect(input).toHaveAttribute("data-isvalidating", "false");
    });
    expect(onChangeAsync).not.toHaveBeenCalled();
  });
});
