import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Field } from "./field";
import { Form } from "./form";
import { FormState } from "./form-state";
import { FormProps, Validation } from "./types";
import { createFieldState, setErrorMessage } from "./validation";

const required = (value: string) => (value ? undefined : "Required");

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

function TestInput({
  testId = "input",
  validation,
  debounceMs = 10,
}: {
  testId?: string;
  validation?: Validation<string>;
  debounceMs?: number;
}) {
  const [state, setState] = useState(createFieldState(""));
  return (
    <Field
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
        focusRef,
        errorMessage,
        isTouched,
        isValidating,
      }) => (
        <input
          data-testid={testId}
          value={value}
          ref={focusRef}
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
        <TestInput testId="a" validation={{ onSubmit: onFieldSubmit }} />
        <TestInput testId="b" validation={{ onSubmit: onFieldSubmit }} />
      </>,
    );

    await submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onFieldSubmit).toHaveBeenCalledTimes(2);
    expect(onSubmit.mock.calls[0][0].defaultPrevented).toBe(true);
  });

  it("should not call onSubmit and should show errors when a field is invalid", async () => {
    const onSubmit = vi.fn();
    const { submit } = renderForm(
      { onSubmit },
      <>
        <TestInput testId="a" />
        <TestInput testId="b" validation={{ onSubmit: required }} />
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
        <TestInput testId="a" />
        <TestInput testId="b" validation={{ onSubmit: required }} />
        <TestInput testId="c" validation={{ onSubmit: required }} />
      </>,
    );

    await submit();

    await waitFor(() => expect(screen.getByTestId("b")).toHaveFocus());
    expect(window.scrollTo).toHaveBeenCalled();
  });

  it("should not focus or scroll when focusFirstError is false", async () => {
    const { submit } = renderForm(
      { focusFirstError: false },
      <TestInput testId="a" validation={{ onSubmit: required }} />,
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

  type Key = "a" | "b" | "c";

  function ServerErrorForm({
    respond,
    focusFirstError,
  }: {
    respond: (data: Record<Key, string>) => Partial<Record<Key, string>>;
    focusFirstError?: boolean;
  }) {
    const [formData, setFormData] = useState({
      a: createFieldState(""),
      b: createFieldState(""),
      c: createFieldState(""),
    });
    return (
      <Form
        focusFirstError={focusFirstError}
        onSubmit={async () => {
          await new Promise((resolve) => setTimeout(resolve, 10));
          const errors = respond({
            a: formData.a.value,
            b: formData.b.value,
            c: formData.c.value,
          });
          setFormData((prev) => ({
            a: setErrorMessage(prev.a, errors.a),
            b: setErrorMessage(prev.b, errors.b),
            c: setErrorMessage(prev.c, errors.c),
          }));
        }}
      >
        {(["a", "b", "c"] as const).map((key) => (
          <Field
            key={key}
            state={formData[key]}
            onChange={(field) =>
              setFormData((prev) => ({ ...prev, [key]: field }))
            }
            validation={{
              onChange: (value) =>
                value === "bad" ? "Client error" : undefined,
            }}
            validationMode="dirty"
          >
            {({ value, handleChange, focusRef, errorMessage, isValid }) => (
              <input
                data-testid={key}
                value={value}
                ref={focusRef}
                onChange={(e) => handleChange(e.target.value)}
                data-errormessage={errorMessage}
                data-isvalid={isValid}
              />
            )}
          </Field>
        ))}
        <FormState>
          {({ isValid }) => (
            <output data-testid="form-valid">{String(isValid)}</output>
          )}
        </FormState>
        <button type="submit">Submit</button>
      </Form>
    );
  }

  const clickSubmit = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole("button", { name: "Submit" }));

  it("should show server errors set by onSubmit and focus the first one", async () => {
    const user = userEvent.setup();
    render(<ServerErrorForm respond={() => ({ c: "Too long", b: "Taken" })} />);

    await clickSubmit(user);

    await waitFor(() => expect(screen.getByTestId("b")).toHaveFocus());
    expect(screen.getByTestId("b")).toHaveAttribute(
      "data-errormessage",
      "Taken",
    );
    expect(screen.getByTestId("b")).toHaveAttribute("data-isvalid", "false");
    expect(screen.getByTestId("c")).toHaveAttribute(
      "data-errormessage",
      "Too long",
    );
    expect(screen.getByTestId("a")).not.toHaveAttribute("data-errormessage");
    expect(screen.getByTestId("form-valid")).toHaveTextContent("false");
  });

  it("should not move focus when onSubmit sets no server errors", async () => {
    const user = userEvent.setup();
    render(<ServerErrorForm respond={() => ({})} />);
    const button = screen.getByRole("button", { name: "Submit" });

    await user.click(button);
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(button).toHaveFocus();
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it("should not focus server errors when focusFirstError is false", async () => {
    const user = userEvent.setup();
    render(
      <ServerErrorForm
        respond={() => ({ a: "Taken" })}
        focusFirstError={false}
      />,
    );

    await clickSubmit(user);

    await waitFor(() =>
      expect(screen.getByTestId("a")).toHaveAttribute(
        "data-errormessage",
        "Taken",
      ),
    );
    expect(screen.getByTestId("a")).not.toHaveFocus();
  });

  it("should hide a server error once the value changes", async () => {
    const user = userEvent.setup();
    render(<ServerErrorForm respond={() => ({ a: "Taken" })} />);
    const input = screen.getByTestId("a");

    await clickSubmit(user);
    await waitFor(() =>
      expect(input).toHaveAttribute("data-errormessage", "Taken"),
    );

    await user.type(input, "x");
    expect(input).not.toHaveAttribute("data-errormessage");
    expect(input).toHaveAttribute("data-isvalid", "true");
    expect(screen.getByTestId("form-valid")).toHaveTextContent("true");
  });

  it("should prefer client errors over server errors", async () => {
    const user = userEvent.setup();
    render(<ServerErrorForm respond={() => ({ a: "Taken" })} />);
    const input = screen.getByTestId("a");

    await user.type(input, "ba");
    await clickSubmit(user);
    await waitFor(() =>
      expect(input).toHaveAttribute("data-errormessage", "Taken"),
    );

    await user.type(input, "d");
    expect(input).toHaveAttribute("data-errormessage", "Client error");
  });

  it("should show a repeated server error again after the next submit", async () => {
    const user = userEvent.setup();
    render(<ServerErrorForm respond={() => ({ a: "Taken" })} />);
    const input = screen.getByTestId("a");

    await clickSubmit(user);
    await waitFor(() =>
      expect(input).toHaveAttribute("data-errormessage", "Taken"),
    );
    await user.type(input, "x");
    expect(input).not.toHaveAttribute("data-errormessage");

    await clickSubmit(user);
    await waitFor(() =>
      expect(input).toHaveAttribute("data-errormessage", "Taken"),
    );
  });

  it("should not bring back a dismissed server error when client validation fails", async () => {
    const user = userEvent.setup();
    const respond = vi.fn(() => ({ a: "Taken" }));
    render(<ServerErrorForm respond={respond} />);
    const a = screen.getByTestId("a");

    await clickSubmit(user);
    await waitFor(() =>
      expect(a).toHaveAttribute("data-errormessage", "Taken"),
    );
    await user.type(a, "x");
    await user.type(screen.getByTestId("b"), "bad");

    await clickSubmit(user);

    await waitFor(() => expect(screen.getByTestId("b")).toHaveFocus());
    expect(respond).toHaveBeenCalledTimes(1);
    expect(a).not.toHaveAttribute("data-errormessage");
  });

  it("should call onSubmit even while a server error is shown", async () => {
    const user = userEvent.setup();
    const respond = vi.fn(() => ({ a: "Taken" }));
    render(<ServerErrorForm respond={respond} />);

    await clickSubmit(user);
    await waitFor(() => expect(respond).toHaveBeenCalledTimes(1));
    await clickSubmit(user);

    await waitFor(() => expect(respond).toHaveBeenCalledTimes(2));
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

  it("should focus the current element after a field's element remounts", async () => {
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
            {({ focusRef }) => (
              <input key={version} ref={focusRef} data-testid={`v${version}`} />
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
