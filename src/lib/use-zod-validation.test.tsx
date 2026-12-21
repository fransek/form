import { act, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React, { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import * as zm from "zod/mini";
import * as z3 from "zod/v3";
import { useZodValidation, ZodFieldValidation } from "../zod";
import { Field } from "./field";
import { Form } from "./form";
import { AsyncValidator, FieldRenderProps, FieldState } from "./types";
import { createFieldState, setErrorMessage } from "./validation";

const keys = ["username", "password", "confirm"] as const;
type Key = (typeof keys)[number];

const mismatch = { message: "Passwords do not match", path: ["confirm"] };

const schema = z
  .object({
    username: z.string().min(3, "Too short"),
    password: z.string().min(3, "Too short"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, mismatch);

interface TestFormProps {
  schema?: Pick<typeof schema, "safeParse" | "_zod">;
  checkUsername?: AsyncValidator<string>;
  onSubmit?: () => void;
}

const fields = {} as Record<Key, FieldRenderProps<string>>;
let validations: Record<Key, ZodFieldValidation>[] = [];

function TestForm({
  schema: testSchema = schema,
  checkUsername,
  onSubmit,
}: TestFormProps) {
  const [form, setForm] = useState<Record<Key, FieldState<string>>>({
    username: createFieldState(""),
    password: createFieldState(""),
    confirm: createFieldState(""),
  });
  const validation = useZodValidation(testSchema, form);
  validations.push(validation);

  return (
    <Form onSubmit={onSubmit} debounceMs={10}>
      {keys.map((key) => (
        <Field
          key={key}
          state={form[key]}
          onChange={(state) => setForm((prev) => ({ ...prev, [key]: state }))}
          validation={
            key === "username"
              ? { ...validation.username, onChangeAsync: checkUsername }
              : validation[key]
          }
        >
          {(field) => {
            fields[key] = field;
            return (
              <>
                <input
                  aria-label={key}
                  value={field.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                />
                <p data-testid={key}>{field.errorMessage}</p>
              </>
            );
          }}
        </Field>
      ))}
      <button
        type="button"
        onClick={() =>
          setForm((prev) => ({
            ...prev,
            username: setErrorMessage(prev.username, "Not allowed"),
          }))
        }
      >
        Set server error
      </button>
      <button type="submit">Submit</button>
    </Form>
  );
}

function setup(props?: TestFormProps) {
  validations = [];
  const user = userEvent.setup();
  render(<TestForm {...props} />);
  return {
    user,
    type: async (key: Key, text: string) => {
      await user.type(screen.getByLabelText(key), text);
      await user.tab();
    },
  };
}

const expectError = (key: Key, message: string) =>
  expect(screen.getByTestId(key).textContent).toBe(message);

describe("useZodValidation", () => {
  it("validates each field against its key", async () => {
    const { type } = setup();
    await type("username", "ab");
    expectError("username", "Too short");
    expectError("password", "");
    await type("username", "c");
    expectError("username", "");
  });

  it("revalidates a dependent field when another field changes", async () => {
    const { type } = setup();
    await type("password", "abc");
    await type("confirm", "abc");
    expectError("confirm", "");
    await type("password", "d");
    expectError("confirm", "Passwords do not match");
    await type("confirm", "d");
    expectError("confirm", "");
  });

  it("does not show errors on untouched dependent fields", async () => {
    const { type } = setup();
    await type("password", "abc");
    expectError("confirm", "");
  });

  it.each([
    ["password", "confirm"],
    ["confirm", "password"],
  ] as const)("handles %s and %s changing together", async (first, second) => {
    const { type } = setup();
    await type("password", "abc");
    await type("confirm", "abc");
    act(() => {
      fields[first].handleChange("xyz");
      fields[second].handleChange("xyz");
    });
    expectError("confirm", "");
    expectError("password", "");
  });

  it("runs an async check once the field passes the schema", async () => {
    const { type } = setup({ checkUsername: async () => "Already taken" });
    await type("username", "ab");
    expectError("username", "Too short");
    act(() => fields.username.handleChange("abc"));
    expect(await screen.findByText("Already taken")).toBeInTheDocument();
  });

  it("keeps errors from other sources when an unrelated field changes", async () => {
    const { user, type } = setup();
    await type("username", "abc");
    await user.click(screen.getByText("Set server error"));
    await type("password", "abc");
    expectError("username", "Not allowed");
  });

  it("keeps the validation of unaffected fields stable", async () => {
    const { type } = setup();
    await type("password", "abc");
    const before = validations[validations.length - 1];
    await type("username", "abc");
    const after = validations[validations.length - 1];
    expect(after.password).toBe(before.password);
    expect(after.confirm).toBe(before.confirm);
  });

  it("submits only when every field passes", async () => {
    const onSubmit = vi.fn();
    const { user, type } = setup({ onSubmit });
    await user.click(screen.getByText("Submit"));
    expectError("username", "Too short");
    expectError("password", "Too short");
    expect(onSubmit).not.toHaveBeenCalled();

    await type("username", "abc");
    await type("password", "abc");
    await user.click(screen.getByText("Submit"));
    expectError("confirm", "Passwords do not match");
    expect(onSubmit).not.toHaveBeenCalled();

    await type("confirm", "abc");
    await user.click(screen.getByText("Submit"));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("revalidates when the schema changes", async () => {
    const strict = z.object({
      username: z.string().min(5, "Needs 5"),
      password: z.string(),
      confirm: z.string(),
    });
    const user = userEvent.setup();
    const { rerender } = render(<TestForm />);
    await user.type(screen.getByLabelText("username"), "abc");
    await user.tab();
    expectError("username", "");
    rerender(<TestForm schema={strict} />);
    expectError("username", "Needs 5");
  });
});

describe("useZodValidation schema support", () => {
  const form = {
    name: createFieldState(""),
    type: createFieldState<string | null>(null),
  };

  function firstErrors(
    useValidation: () => Record<"name" | "type", ZodFieldValidation>,
  ) {
    const { current: result } = renderHook(useValidation).result;
    return [
      result.name.onChange.validator(""),
      result.type.onChange.validator(null),
    ];
  }

  it("works with zod v4, v3 and mini", () => {
    const v4 = z.object({
      name: z.string().min(1, "Required"),
      type: z.enum(["a", "b"], "Pick one"),
    });
    const v3 = z3.object({
      name: z3.string().min(1, "Required"),
      type: z3.enum(["a", "b"], { message: "Pick one" }),
    });
    const mini = zm.object({
      name: zm.string().check(zm.minLength(1, "Required")),
      type: zm.enum(["a", "b"], "Pick one"),
    });
    const expected = ["Required", "Pick one"];
    expect(firstErrors(() => useZodValidation(v4, form))).toEqual(expected);
    expect(firstErrors(() => useZodValidation(v3, form))).toEqual(expected);
    expect(firstErrors(() => useZodValidation(mini, form))).toEqual(expected);
  });

  it("requires a field for every key of the schema", () => {
    const union = z.union([
      z.object({ name: z.string() }),
      z.object({ type: z.string() }),
    ]);
    function useTypeTests() {
      // @ts-expect-error `type` is missing
      useZodValidation(z.object({ name: z.string(), type: z.string() }), {
        name: form.name,
      });
      // @ts-expect-error `type` is missing from the second variant
      useZodValidation(union, { name: form.name });
      // @ts-expect-error unknown key
      return useZodValidation(union, form).nmae;
    }
    expect(useTypeTests).toBeTypeOf("function");
  });
});
