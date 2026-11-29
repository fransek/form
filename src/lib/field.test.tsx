import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React, { useState } from "react";
import { vi } from "vitest";
import { Field } from "./field";
import { Form } from "./form";
import {
  asyncMinLengthValidator,
  asyncSpecificValueValidator,
  blurInput,
  expectAttribute,
  expectErrorMessage,
  makeFieldDirty,
  minLengthValidator,
  setupTest,
  specificValueValidator,
} from "./test/test-utils";
import { Validation } from "./types";
import { createFieldState } from "./validation";

describe("Field", () => {
  afterEach(() => {
    cleanup();
  });

  it("should render", () => {
    const { input } = setupTest();
    expect(input).toBeInTheDocument();
  });

  describe("initial state", () => {
    it("should render with initial empty value", () => {
      const { input } = setupTest();
      expect((input as HTMLInputElement).value).toBe("");
    });

    it("should have correct initial state attributes", () => {
      const { input } = setupTest();
      expectAttribute(input, "data-isvalid", "true");
      expectAttribute(input, "data-isdirty", "false");
      expectAttribute(input, "data-istouched", "false");
      expectAttribute(input, "data-isvalidating", "false");
    });

    it("should have no error message initially", () => {
      const { input } = setupTest();
      expectErrorMessage(input, null);
    });
  });

  describe("handleChange", () => {
    it("should update value when input changes", async () => {
      const { user, input } = setupTest();
      await user.type(input, "test");
      expect((input as HTMLInputElement).value).toBe("test");
    });

    it("should keep isTouched false when value changes", async () => {
      const { user, input } = setupTest();
      await user.type(input, "a");
      expectAttribute(input, "data-istouched", "false");
    });

    it("should set isDirty to true on first change", async () => {
      const { user, input } = setupTest();
      await user.type(input, "a");
      expectAttribute(input, "data-isdirty", "true");
    });

    it("should set isDirty to true on subsequent changes after blur", async () => {
      const { user, input } = setupTest();
      await user.type(input, "a");
      await blurInput(input);

      await waitFor(() => expectAttribute(input, "data-isdirty", "true"));

      await user.type(input, "b");
      expectAttribute(input, "data-isdirty", "true");
    });

    it("should not validate before blur when validationMode is touched", async () => {
      const validator = vi.fn(minLengthValidator(3));
      const { user, input } = setupTest({
        validationMode: "touched",
        validation: { onChange: validator },
      });

      await user.type(input, "a");

      expect(validator).not.toHaveBeenCalled();
      expectAttribute(input, "data-istouched", "false");
      expectAttribute(input, "data-isvalid", "true");
      expectErrorMessage(input, null);
    });

    it("should validate on change when validationMode is touchedOrDirty", async () => {
      const validator = vi.fn(minLengthValidator(3));
      const { user, input } = setupTest({
        validationMode: "touchedOrDirty",
        validation: { onChange: validator },
      });

      await user.type(input, "a");

      expect(validator).toHaveBeenCalledWith("a");
      expectAttribute(input, "data-istouched", "false");
      expectAttribute(input, "data-isvalid", "false");
      expectErrorMessage(input, "Minimum 3 characters");
    });
  });

  describe("handleBlur", () => {
    it("should do nothing if field is not touched", async () => {
      const { user, input } = setupTest();
      input.focus();
      await user.tab();
      expectAttribute(input, "data-isdirty", "false");
    });

    it("should mark field as touched even when no blur validation runs", async () => {
      const { user, input } = setupTest();

      input.focus();
      await user.tab();

      await waitFor(() => {
        expectAttribute(input, "data-istouched", "true");
        expectAttribute(input, "data-isdirty", "false");
      });
    });

    it("should set isDirty to true on blur after touch", async () => {
      const { user, input } = setupTest();
      await user.type(input, "test");
      await blurInput(input);
      await waitFor(() => expectAttribute(input, "data-isdirty", "true"));
    });

    it("should validate on blur when validationMode is touchedOrDirty and field is pristine", async () => {
      const validator = vi.fn(minLengthValidator(3));
      const { user, input } = setupTest({
        validationMode: "touchedOrDirty",
        validation: { onChange: validator },
      });

      input.focus();
      await user.tab();

      await waitFor(() => {
        expect(validator).toHaveBeenCalledWith("");
        expectAttribute(input, "data-istouched", "true");
        expectAttribute(input, "data-isvalid", "false");
        expectErrorMessage(input, "Minimum 3 characters");
      });
    });
  });

  describe("sync validation on change", () => {
    it("should validate on change with validateOnChange", async () => {
      const validator = vi.fn(minLengthValidator(3));
      const { user, input } = setupTest({
        validation: { onChange: validator },
      });

      await user.type(input, "ab");
      await blurInput(input);

      await waitFor(() => {
        expectAttribute(input, "data-isvalid", "false");
        expectErrorMessage(input, "Minimum 3 characters");
      });

      await user.type(input, "c");
      await waitFor(() => {
        expectAttribute(input, "data-isvalid", "true");
        expectErrorMessage(input, null);
      });
    });

    it("should not validate on change if field is not dirty", async () => {
      const validator = vi.fn(minLengthValidator(3));
      const { user, input } = setupTest({
        validation: { onChange: validator },
      });

      await user.type(input, "ab");
      expectErrorMessage(input, null);
    });

    it("should keep isTouched false when validation fails on change", async () => {
      const validator = vi.fn(minLengthValidator(3));
      const { user, input } = setupTest({
        validation: { onChange: validator },
      });

      await user.type(input, "ab");
      expectAttribute(input, "data-istouched", "false");
    });
  });

  describe("sync validation on blur", () => {
    it("should validate on blur with validateOnBlur", async () => {
      const validator = vi.fn(minLengthValidator(3));
      const { user, input } = setupTest({ validation: { onBlur: validator } });

      await user.type(input, "ab");
      await blurInput(input);

      await waitFor(() => {
        expect(validator).toHaveBeenCalledWith("ab");
        expectAttribute(input, "data-isvalid", "false");
        expectErrorMessage(input, "Minimum 3 characters");
      });
    });

    it("should validate on change if field is dirty and blur is called", async () => {
      const validator = vi.fn(minLengthValidator(3));
      const { user, input } = setupTest({
        validation: { onChange: validator },
      });

      await user.type(input, "ab");
      await blurInput(input);

      await waitFor(() => {
        expectAttribute(input, "data-isdirty", "true");
        expectAttribute(input, "data-isvalid", "false");
      });
    });
  });

  describe("async validation on change", () => {
    it("should validate asynchronously on change with validateOnChangeAsync", async () => {
      const asyncValidator = vi.fn(
        asyncSpecificValueValidator("invalid", "This value is invalid", 100),
      );
      const { user, input } = setupTest({
        validation: { onChangeAsync: asyncValidator },
        debounceMs: 50,
      });

      await user.type(input, "test");
      await blurInput(input);
      await waitFor(() => expectAttribute(input, "data-isdirty", "true"));

      await user.clear(input);
      await user.type(input, "invalid");

      await waitFor(() => expectAttribute(input, "data-isvalidating", "true"));

      await waitFor(() => {
        expectAttribute(input, "data-isvalidating", "false");
        expectAttribute(input, "data-isvalid", "false");
        expectErrorMessage(input, "This value is invalid");
      });
    });

    it("should debounce async validation", async () => {
      const asyncValidator = vi.fn(asyncMinLengthValidator(3, 50));
      const { user, input } = setupTest({
        validation: { onChangeAsync: asyncValidator },
        debounceMs: 100,
      });

      await makeFieldDirty(user, input);
      await user.clear(input);
      await user.type(input, "ab");

      await waitFor(
        () => {
          expect(asyncValidator).toHaveBeenCalled();
        },
        { timeout: 500 },
      );
    });

    it("should cancel previous async validation if new change occurs", async () => {
      const asyncValidator = vi.fn(
        asyncSpecificValueValidator("invalid", "Invalid", 200),
      );
      const { user, input } = setupTest({
        validation: { onChangeAsync: asyncValidator },
        debounceMs: 50,
      });

      await makeFieldDirty(user, input);

      await user.type(input, "in");
      await user.type(input, "valid");

      await waitFor(() => expectAttribute(input, "data-isvalidating", "false"));
    });

    it("should skip async validation if sync validation fails", async () => {
      const syncValidator = vi.fn(minLengthValidator(2));
      const asyncValidator = vi.fn(
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        async (value: string) => {
          await new Promise((resolve) => setTimeout(resolve, 50));
          return undefined;
        },
      );
      const { user, input } = setupTest({
        validation: {
          onChange: syncValidator,
          onChangeAsync: asyncValidator,
        },
        debounceMs: 50,
      });

      await user.type(input, "a");

      await waitFor(() => {
        expect(asyncValidator).not.toHaveBeenCalled();
      });
    });
  });

  describe("async validation on blur", () => {
    it("should validate asynchronously on blur with validateOnBlurAsync", async () => {
      const asyncValidator = vi.fn(
        asyncSpecificValueValidator("invalid", "This value is invalid", 50),
      );
      const { user, input } = setupTest({
        validation: { onBlurAsync: asyncValidator },
      });

      await user.type(input, "invalid");
      await blurInput(input);

      await waitFor(() => expectAttribute(input, "data-isvalidating", "true"));

      await waitFor(() => {
        expectAttribute(input, "data-isvalidating", "false");
        expectAttribute(input, "data-isvalid", "false");
        expectErrorMessage(input, "This value is invalid");
      });
    });

    it("should not commit blur validation when a newer change occurs mid-validation", async () => {
      const blurValidator = vi.fn(
        asyncSpecificValueValidator("bad", "Blur error", 80),
      );
      const { user, input } = setupTest({
        validation: {
          onBlurAsync: blurValidator,
          onChangeAsync: async () => undefined,
        },
        debounceMs: 0,
      });

      await user.type(input, "bad");
      await blurInput(input);

      await waitFor(() => expectAttribute(input, "data-isvalidating", "true"));

      input.focus();
      await user.clear(input);
      await user.type(input, "good");

      await waitFor(() => expectAttribute(input, "data-isvalidating", "false"));

      expect((input as HTMLInputElement).value).toBe("good");
      expectErrorMessage(input, null);
      expect(blurValidator).toHaveBeenCalledTimes(1);
    });
  });

  describe("combined sync and async validation", () => {
    it("should validate with both sync and async validators", async () => {
      const syncValidator = vi.fn(minLengthValidator(3));
      const asyncValidator = vi.fn(
        asyncSpecificValueValidator("taken", "This value is taken", 50),
      );
      const { user, input } = setupTest({
        validation: {
          onChange: syncValidator,
          onChangeAsync: asyncValidator,
        },
        debounceMs: 50,
      });

      await user.type(input, "taken");
      await blurInput(input);

      await waitFor(() => expectAttribute(input, "data-isdirty", "true"));
      await waitFor(() => expectAttribute(input, "data-isvalidating", "false"));
    });

    it("should prefer blur async error when both blur and change async validations fail", async () => {
      const changeValidator = vi.fn(
        asyncSpecificValueValidator("conflict", "Change async error", 10),
      );
      const blurValidator = vi.fn(
        asyncSpecificValueValidator("conflict", "Blur async error", 20),
      );
      const { user, input } = setupTest({
        validation: {
          onChangeAsync: changeValidator,
          onBlurAsync: blurValidator,
        },
        debounceMs: 0,
      });

      await user.type(input, "conflict");
      await blurInput(input);

      await waitFor(() => expectAttribute(input, "data-isvalidating", "false"));

      expect(blurValidator).toHaveBeenCalled();
      expect(changeValidator).toHaveBeenCalled();
      expectErrorMessage(input, "Blur async error");
    });
  });

  describe("error message handling", () => {
    it("should clear error message when validation passes", async () => {
      const validator = vi.fn(minLengthValidator(3));
      const { user, input } = setupTest({
        validation: { onChange: validator },
      });

      await user.type(input, "ab");
      await blurInput(input);

      await waitFor(() => expectErrorMessage(input, "Minimum 3 characters"));

      await user.type(input, "c");
      await blurInput(input);

      await waitFor(() => expectErrorMessage(input, null));
    });

    it("should prioritize blur validation error over change validation error", async () => {
      const changeValidator = vi.fn(minLengthValidator(3));
      const blurValidator = vi.fn(
        specificValueValidator("blur", "Blur: Invalid"),
      );
      const { user, input } = setupTest({
        validation: {
          onChange: changeValidator,
          onBlur: blurValidator,
        },
      });

      await user.type(input, "blur");
      await blurInput(input);

      await waitFor(() => expectErrorMessage(input, "Blur: Invalid"));
    });
  });

  describe("state flags", () => {
    it("should track isValid correctly", async () => {
      const validator = vi.fn(minLengthValidator(3));
      const { user, input } = setupTest({
        validation: { onChange: validator },
      });

      expectAttribute(input, "data-isvalid", "true");

      await user.type(input, "ab");
      expectAttribute(input, "data-isvalid", "true"); // Not dirty yet

      await blurInput(input);

      await waitFor(() => expectAttribute(input, "data-isvalid", "false"));

      await user.type(input, "c");

      await waitFor(() => expectAttribute(input, "data-isvalid", "true"));
    });

    it("should track isTouched correctly", async () => {
      const { user, input } = setupTest();

      expectAttribute(input, "data-istouched", "false");

      await user.type(input, "a");
      expectAttribute(input, "data-istouched", "false");

      await blurInput(input);
      await waitFor(() => expectAttribute(input, "data-istouched", "true"));
    });

    it("should track isDirty correctly", async () => {
      const { user, input } = setupTest();

      expectAttribute(input, "data-isdirty", "false");

      await user.type(input, "a");
      expectAttribute(input, "data-isdirty", "true");
    });

    it("should track isValidating during async validation", async () => {
      const asyncValidator = vi.fn(
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        async (value: string) => {
          await new Promise((resolve) => setTimeout(resolve, 200));
          return undefined;
        },
      );
      const { user, input } = setupTest({
        validation: { onChangeAsync: asyncValidator },
        debounceMs: 50,
      });

      expectAttribute(input, "data-isvalidating", "false");

      await makeFieldDirty(user, input);

      await user.type(input, "test");

      await waitFor(() => expectAttribute(input, "data-isvalidating", "true"), {
        timeout: 200,
      });

      await waitFor(() => expectAttribute(input, "data-isvalidating", "false"));
    });

    it("should ignore stale async results when value changes during validation", async () => {
      const asyncValidator = vi.fn(async (value: string) => {
        await new Promise((resolve) =>
          setTimeout(resolve, value === "bad" ? 80 : 10),
        );
        return value === "bad" ? "Bad value" : undefined;
      });
      const { user, input } = setupTest({
        validation: { onChangeAsync: asyncValidator },
        debounceMs: 0,
        validationMode: "dirty",
      });

      await user.type(input, "bad");

      await waitFor(() => expectAttribute(input, "data-isvalidating", "true"));

      await user.clear(input);
      await user.type(input, "good");

      await waitFor(() => expectAttribute(input, "data-isvalidating", "false"));

      expect(asyncValidator).toHaveBeenCalledWith("bad");
      expect(asyncValidator).toHaveBeenCalledWith("good");
      expectErrorMessage(input, null);
      expectAttribute(input, "data-isvalid", "true");
      expect((input as HTMLInputElement).value).toBe("good");
    });

    it("should revalidate when validator dependencies change", async () => {
      const user = userEvent.setup();

      const TestComponent = () => {
        const [password, setPassword] = useState(createFieldState(""));
        const [repeatPassword, setRepeatPassword] = useState(
          createFieldState(""),
        );

        return (
          <>
            <Field<string> state={password} onChange={setPassword}>
              {({ value, handleChange, handleBlur, focusRef }) => (
                <input
                  data-testid="password-input"
                  value={value}
                  onChange={(e) => handleChange(e.target.value)}
                  onBlur={handleBlur}
                  ref={focusRef}
                />
              )}
            </Field>
            <Field<string>
              state={repeatPassword}
              onChange={setRepeatPassword}
              validation={{
                onChange: {
                  validator: (value) =>
                    value !== password.value
                      ? "Passwords do not match"
                      : undefined,
                  dependencies: [password.value],
                },
              }}
            >
              {({
                value,
                handleChange,
                handleBlur,
                focusRef,
                errorMessage,
                isDirty,
                isTouched,
              }) => (
                <input
                  data-testid="repeat-password-input"
                  value={value}
                  onChange={(e) => handleChange(e.target.value)}
                  onBlur={handleBlur}
                  ref={focusRef}
                  data-errormessage={errorMessage}
                  data-isdirty={isDirty}
                  data-istouched={isTouched}
                />
              )}
            </Field>
          </>
        );
      };

      render(<TestComponent />);
      const passwordInput = screen.getByTestId("password-input");
      const repeatPasswordInput = screen.getByTestId("repeat-password-input");

      await user.type(repeatPasswordInput, "abc");
      await blurInput(repeatPasswordInput);

      await waitFor(() => {
        expectErrorMessage(repeatPasswordInput, "Passwords do not match");
        expectAttribute(repeatPasswordInput, "data-isdirty", "true");
        expectAttribute(repeatPasswordInput, "data-istouched", "true");
      });

      await user.type(passwordInput, "abc");

      await waitFor(() => {
        expectErrorMessage(repeatPasswordInput, null);
      });
    });

    it("should run only validators whose dependency arrays changed", async () => {
      const user = userEvent.setup();
      const asyncPasswordValidator = vi.fn(async () => "Async should not run");
      const asyncRoleValidator = vi.fn(async () => "Async role mismatch");

      const TestComponent = () => {
        const [password, setPassword] = useState(createFieldState(""));
        const [role, setRole] = useState(createFieldState("user"));
        const [repeatPassword, setRepeatPassword] = useState(
          createFieldState(""),
        );

        return (
          <>
            <Field<string> state={password} onChange={setPassword}>
              {({ value, handleChange, handleBlur, focusRef }) => (
                <input
                  data-testid="password-input"
                  value={value}
                  onChange={(e) => handleChange(e.target.value)}
                  onBlur={handleBlur}
                  ref={focusRef}
                />
              )}
            </Field>
            <Field<string> state={role} onChange={setRole}>
              {({ value, handleChange, handleBlur, focusRef }) => (
                <input
                  data-testid="role-input"
                  value={value}
                  onChange={(e) => handleChange(e.target.value)}
                  onBlur={handleBlur}
                  ref={focusRef}
                />
              )}
            </Field>
            <Field<string>
              state={repeatPassword}
              onChange={setRepeatPassword}
              validation={{
                onChange: {
                  validator: (value) =>
                    value !== password.value
                      ? "Passwords do not match"
                      : undefined,
                  dependencies: [password.value],
                },
                onChangeAsync: {
                  validator: asyncPasswordValidator,
                  dependencies: [role.value],
                },
                onBlurAsync: {
                  validator: asyncRoleValidator,
                  dependencies: [role.value],
                },
              }}
            >
              {({
                value,
                handleChange,
                handleBlur,
                focusRef,
                errorMessage,
              }) => (
                <input
                  data-testid="repeat-password-input"
                  value={value}
                  onChange={(e) => handleChange(e.target.value)}
                  onBlur={handleBlur}
                  ref={focusRef}
                  data-errormessage={errorMessage}
                />
              )}
            </Field>
          </>
        );
      };

      render(<TestComponent />);
      const passwordInput = screen.getByTestId("password-input");
      const roleInput = screen.getByTestId("role-input");
      const repeatPasswordInput = screen.getByTestId("repeat-password-input");

      await user.type(repeatPasswordInput, "abc");
      await blurInput(repeatPasswordInput);

      await waitFor(() => {
        expectErrorMessage(repeatPasswordInput, "Passwords do not match");
      });

      asyncPasswordValidator.mockClear();
      asyncRoleValidator.mockClear();

      await user.type(passwordInput, "abc");

      await waitFor(() => {
        expectErrorMessage(repeatPasswordInput, null);
      });

      expect(asyncPasswordValidator).not.toHaveBeenCalled();
      expect(asyncRoleValidator).not.toHaveBeenCalled();

      await user.clear(roleInput);
      await user.type(roleInput, "admin");

      await waitFor(() => {
        expect(asyncPasswordValidator).toHaveBeenCalled();
        expect(asyncRoleValidator).toHaveBeenCalled();
      });
    });

    it("should not keep isValidating true when dependency change does not rerun async validator", async () => {
      const user = userEvent.setup();

      const TestComponent = () => {
        const [password, setPassword] = useState(createFieldState("taken"));
        const [repeatPassword, setRepeatPassword] = useState(
          createFieldState(""),
        );

        return (
          <>
            <Field<string> state={password} onChange={setPassword}>
              {({ value, handleChange, handleBlur, focusRef }) => (
                <input
                  data-testid="password-input"
                  value={value}
                  onChange={(e) => handleChange(e.target.value)}
                  onBlur={handleBlur}
                  ref={focusRef}
                />
              )}
            </Field>
            <Field<string>
              state={repeatPassword}
              onChange={setRepeatPassword}
              validation={{
                onChange: {
                  validator: (value) =>
                    value !== password.value
                      ? "Passwords do not match"
                      : undefined,
                  dependencies: [password.value],
                },
                onChangeAsync: async (value) => {
                  await new Promise((resolve) => setTimeout(resolve, 200));
                  return value === "taken" ? "Taken" : undefined;
                },
              }}
              debounceMs={100}
              validationMode="dirty"
            >
              {({
                value,
                handleChange,
                handleBlur,
                focusRef,
                isValidating,
              }) => (
                <input
                  data-testid="repeat-password-input"
                  value={value}
                  onChange={(e) => handleChange(e.target.value)}
                  onBlur={handleBlur}
                  ref={focusRef}
                  data-isvalidating={isValidating}
                />
              )}
            </Field>
          </>
        );
      };

      render(<TestComponent />);
      const passwordInput = screen.getByTestId("password-input");
      const repeatPasswordInput = screen.getByTestId("repeat-password-input");

      await user.type(repeatPasswordInput, "taken");
      await waitFor(() =>
        expectAttribute(repeatPasswordInput, "data-isvalidating", "true"),
      );

      await user.type(passwordInput, "x");
      expectAttribute(repeatPasswordInput, "data-isvalidating", "false");
    });
  });

  describe("submit validation", () => {
    const renderInForm = (
      validation?: Validation<string>,
      skipAsyncValidationOnSubmit?: boolean,
      fieldSkipAsyncValidationOnSubmit?: boolean,
    ) => {
      const onChangeSpy = vi.fn();
      const onSubmit = vi.fn();
      const TestField = () => {
        const [field, setField] = useState(createFieldState(""));
        return (
          <Form
            onSubmit={onSubmit}
            focusFirstError={false}
            skipAsyncValidationOnSubmit={skipAsyncValidationOnSubmit}
          >
            <Field<string>
              state={field}
              onChange={(next) => {
                onChangeSpy(next);
                setField(next);
              }}
              validation={validation}
              debounceMs={0}
              skipAsyncValidationOnSubmit={fieldSkipAsyncValidationOnSubmit}
            >
              {({
                handleChange,
                handleBlur,
                focusRef,
                value,
                errorMessage,
              }) => (
                <input
                  data-testid="input"
                  ref={focusRef}
                  value={String(value)}
                  onChange={(e) => handleChange(e.target.value as string)}
                  onBlur={handleBlur}
                  data-errormessage={errorMessage}
                />
              )}
            </Field>
            <button type="submit">Submit</button>
          </Form>
        );
      };

      const user = userEvent.setup();
      render(<TestField />);
      const input = screen.getByTestId("input") as HTMLInputElement;
      const submit = () =>
        user.click(screen.getByRole("button", { name: "Submit" }));

      return { input, user, submit, onChangeSpy, onSubmit };
    };

    it("should rerun onChange during submit when the value is unchanged", async () => {
      const onChange = vi.fn(() => undefined);
      const { input, user, submit, onChangeSpy, onSubmit } = renderInForm({
        onChange,
      });

      await user.type(input, "abc");
      await user.tab();

      onChangeSpy.mockClear();
      onChange.mockClear();

      await submit();

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(onChange).toHaveBeenCalledWith("abc");
      expect(onChangeSpy).toHaveBeenCalledTimes(1);
      const committedState = onChangeSpy.mock.calls[0][0];
      expect(committedState.errorMessage).toBeUndefined();
      expect(committedState.isValid).toBe(true);
    });

    it("should run submit validation and commit the result once", async () => {
      const asyncSubmit = vi.fn(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        return "Submit async error";
      });
      const { input, user, submit, onChangeSpy, onSubmit } = renderInForm({
        onSubmit: () => undefined,
        onSubmitAsync: asyncSubmit,
      });

      await user.type(input, "abc");
      await user.tab();

      const callsBeforeSubmit = onChangeSpy.mock.calls.length;

      await submit();

      await waitFor(() =>
        expectAttribute(input, "data-errormessage", "Submit async error"),
      );
      expect(asyncSubmit).toHaveBeenCalledWith("abc");
      expect(onSubmit).not.toHaveBeenCalled();
      expect(onChangeSpy.mock.calls.length).toBe(callsBeforeSubmit + 1);
      expect(onChangeSpy.mock.lastCall?.[0].isValid).toBe(false);
    });

    it("should rerun onChangeAsync and onBlurAsync during submit validation by default", async () => {
      const onChangeAsync = vi.fn(async () => "Change async error");
      const onBlurAsync = vi.fn(async () => "Blur async error");
      const onSubmit = vi.fn(() => undefined);
      const onSubmitAsync = vi.fn(async () => "Submit async error");
      const {
        input,
        user,
        submit,
        onSubmit: formOnSubmit,
      } = renderInForm({
        onChangeAsync,
        onBlurAsync,
        onSubmit,
        onSubmitAsync,
      });

      await user.type(input, "abc");
      await user.tab();
      onChangeAsync.mockClear();
      onBlurAsync.mockClear();
      onSubmit.mockClear();
      onSubmitAsync.mockClear();

      await submit();

      await waitFor(() => expect(onSubmitAsync).toHaveBeenCalledTimes(1));
      expect(onChangeAsync).toHaveBeenCalledWith("abc");
      expect(onBlurAsync).toHaveBeenCalledWith("abc");
      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(formOnSubmit).not.toHaveBeenCalled();
    });

    it.each([
      ["field option", undefined, true],
      ["form default", true, undefined],
    ])(
      "should skip onChangeAsync and onBlurAsync during submit validation when the %s is enabled",
      async (_, formSkip, fieldSkip) => {
        const onChangeAsync = vi.fn(async () => "Change async error");
        const onBlurAsync = vi.fn(async () => "Blur async error");
        const onSubmitAsync = vi.fn(async () => undefined);
        const {
          input,
          user,
          submit,
          onSubmit: formOnSubmit,
        } = renderInForm(
          {
            onChangeAsync,
            onBlurAsync,
            onSubmit: () => undefined,
            onSubmitAsync,
          },
          formSkip,
          fieldSkip,
        );

        await user.type(input, "abc");
        await user.tab();
        onChangeAsync.mockClear();
        onBlurAsync.mockClear();
        onSubmitAsync.mockClear();

        await submit();

        await waitFor(() => expect(formOnSubmit).toHaveBeenCalledTimes(1));
        expect(onChangeAsync).not.toHaveBeenCalled();
        expect(onBlurAsync).not.toHaveBeenCalled();
        expect(onSubmitAsync).toHaveBeenCalledTimes(1);
      },
    );
  });
});
