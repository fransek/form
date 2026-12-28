import { useInsertionEffect, useMemo, useState } from "react";
import { FieldState, SyncValidatorWithDependencies } from "./types";
import { SafeParseResult } from "./zod";

/**
 * The subset of a Zod object schema used by {@link useZodValidation}. Matches
 * schemas from `zod` (v3 and v4) and `zod/mini`, without depending on a
 * specific Zod version.
 */
export type ZodLikeObjectSchema = {
  safeParse(value: unknown): SafeParseResult;
} & ({ _zod: { input: unknown } } | { _input: unknown });

type SchemaInput<S> = S extends { _zod: { input: infer I } }
  ? I
  : S extends { _input: infer I }
    ? I
    : never;

// Distributes over unions, so that every variant's keys are included.
type KeyOfUnion<T> = T extends unknown ? Extract<keyof T, string> : never;

/** The keys of the values accepted by a Zod object schema. */
export type ZodSchemaKey<S extends ZodLikeObjectSchema> = KeyOfUnion<
  SchemaInput<S>
>;

/** The `validation` of a single field, created by {@link useZodValidation}. */
export interface ZodFieldValidation {
  onChange: SyncValidatorWithDependencies<unknown>;
}

interface ParsedForm {
  schema: ZodLikeObjectSchema;
  values: Record<string, unknown>;
  /** The message of the first issue of each invalid field. */
  messages: Map<string, string>;
}

interface FieldEntry {
  /** The field's message as of the last render or validator run. */
  message: string | undefined;
  validation: ZodFieldValidation;
}

function getValues(form: Record<string, FieldState<unknown>>) {
  return Object.fromEntries(
    Object.entries(form).map(([key, state]) => [key, state.value]),
  );
}

function parseForm(
  schema: ZodLikeObjectSchema,
  values: Record<string, unknown>,
): ParsedForm {
  const messages = new Map<string, string>();
  const result = schema.safeParse(values);
  if (!result.success) {
    for (const { path, message } of result.error.issues) {
      const key = path?.[0];
      if (key !== undefined && !messages.has(String(key))) {
        messages.set(String(key), message);
      }
    }
  }
  return { schema, values, messages };
}

/**
 * Creates the validations of a form's fields, and tracks the result each field
 * last saw so that only the affected fields revalidate.
 */
function createFieldValidations(initial: ParsedForm) {
  let latest = initial;
  const entries = new Map<string, FieldEntry>();

  function validateKey(key: string, value: unknown) {
    if (!Object.is(latest.values[key], value)) {
      // Keep the new value, so that other fields changed before the next
      // render are validated against it.
      latest = parseForm(latest.schema, { ...latest.values, [key]: value });
    }
    const message = latest.messages.get(key);
    const entry = entries.get(key);
    if (entry) {
      entry.message = message;
    }
    return message;
  }

  function getValidation(key: string, message: string | undefined) {
    const entry = entries.get(key);
    if (entry && entry.message === message) {
      return entry.validation;
    }
    // The result differs from what the field last saw, so something other than
    // its own value changed it. A new dependency makes the field revalidate.
    const validation: ZodFieldValidation = {
      onChange: {
        validator: (value) => validateKey(key, value),
        dependencies: [{}],
      },
    };
    entries.set(key, { message, validation });
    return validation;
  }

  return {
    /** Sets the committed form that validators run against. */
    commit(parsed: ParsedForm) {
      latest = parsed;
    },
    /**
     * Returns the validation of every field. Safe to call during render: if
     * the render is discarded, a field at most revalidates once more.
     */
    get({ values, messages }: ParsedForm) {
      return Object.fromEntries(
        Object.keys(values).map((key) => [
          key,
          getValidation(key, messages.get(key)),
        ]),
      );
    },
  };
}

/**
 * Validates the fields of a form against a Zod object schema, including rules
 * that compare fields. Returns the `validation` to pass to each field, by key.
 *
 * Dependencies between fields are inferred: a field revalidates when a change
 * to another field changes the result of its own validation. Each field shows
 * the first issue at (or below) its key.
 *
 * The schema must be synchronous. Add async checks per field, e.g.
 * `validation={{ ...validation.email, onChangeAsync: checkAvailable }}`.
 *
 * Issues that don't belong to a mounted field, such as those of a refinement
 * without a `path`, are not shown and don't prevent the form from submitting.
 *
 * @example
 * const validation = useZodValidation(schema, form);
 *
 * <Field
 *   state={form.confirm}
 *   onChange={(confirm) => setForm((prev) => ({ ...prev, confirm }))}
 *   validation={validation.confirm}
 * >
 */
export function useZodValidation<S extends ZodLikeObjectSchema>(
  schema: S,
  form: Record<ZodSchemaKey<S>, FieldState<unknown>>,
): Record<ZodSchemaKey<S>, ZodFieldValidation> {
  const parsed = useMemo(
    () => parseForm(schema, getValues(form)),
    [schema, form],
  );
  const [validations] = useState(() => createFieldValidations(parsed));

  // Runs before the effects of the fields, which may call the validators.
  useInsertionEffect(() => {
    validations.commit(parsed);
  });

  return validations.get(parsed) as Record<ZodSchemaKey<S>, ZodFieldValidation>;
}
