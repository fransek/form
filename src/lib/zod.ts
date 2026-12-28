import { AsyncValidator, SyncValidator } from "./types";

interface ZodLikeIssue {
  message: string;
  path?: ReadonlyArray<PropertyKey>;
}

export type SafeParseResult =
  | { success: true }
  | { success: false; error: { issues: ReadonlyArray<ZodLikeIssue> } };

/**
 * The subset of a Zod schema used by {@link zodValidator} and
 * {@link zodValidatorAsync}. Matches schemas from `zod` (v3 and v4) and
 * `zod/mini`, without depending on a specific Zod version.
 */
export interface ZodLikeSchema<T> {
  safeParse(value: T): SafeParseResult;
  safeParseAsync(value: T): Promise<SafeParseResult>;
}

function firstIssueMessage(result: SafeParseResult) {
  return result.success ? undefined : result.error.issues[0]?.message;
}

/**
 * Creates a {@link SyncValidator} from a Zod schema. Returns the message of
 * the first issue, or `undefined` if the value passes.
 *
 * Zod throws when parsing synchronously with async refinements or transforms;
 * use {@link zodValidatorAsync} for those schemas.
 *
 * @example
 * validation={{ onChange: zodValidator(z.string().min(1, "Required")) }}
 */
export function zodValidator<T>(
  schema: Pick<ZodLikeSchema<T>, "safeParse">,
): SyncValidator<T> {
  return (value) => firstIssueMessage(schema.safeParse(value));
}

/**
 * Creates an {@link AsyncValidator} from a Zod schema, supporting async
 * refinements and transforms. Resolves with the message of the first issue,
 * or `undefined` if the value passes.
 *
 * @example
 * validation={{ onBlurAsync: zodValidatorAsync(emailSchema) }}
 */
export function zodValidatorAsync<T>(
  schema: Pick<ZodLikeSchema<T>, "safeParseAsync">,
): AsyncValidator<T> {
  return async (value) => firstIssueMessage(await schema.safeParseAsync(value));
}

/**
 * The location of a field within the values parsed by an object schema: a
 * single key (`"email"`) or a path (`["items", 0, "name"]`).
 */
export type ZodSchemaPath = PropertyKey | ReadonlyArray<PropertyKey>;

function toPath(path: ZodSchemaPath): ReadonlyArray<PropertyKey> {
  return Array.isArray(path) ? path : [path as PropertyKey];
}

/** Returns a copy of `target` with `value` set at `path`, copying each level. */
function setAtPath(
  target: unknown,
  path: ReadonlyArray<PropertyKey>,
  value: unknown,
): unknown {
  if (path.length === 0) {
    return value;
  }
  const [key, ...rest] = path;
  if (Array.isArray(target)) {
    const copy = [...target];
    copy[key as number] = setAtPath(copy[key as number], rest, value);
    return copy;
  }
  const record = (target ?? {}) as Record<PropertyKey, unknown>;
  return { ...record, [key]: setAtPath(record[key], rest, value) };
}

// Zod uses numbers for array indices; compare as strings so `"0"` matches `0`.
function startsWithPath(
  issuePath: ReadonlyArray<PropertyKey> | undefined,
  path: ReadonlyArray<PropertyKey>,
) {
  return (
    issuePath !== undefined &&
    issuePath.length >= path.length &&
    path.every((key, index) => String(key) === String(issuePath[index]))
  );
}

function issueMessageAt(
  result: SafeParseResult,
  path: ReadonlyArray<PropertyKey>,
) {
  return result.success
    ? undefined
    : result.error.issues.find((issue) => startsWithPath(issue.path, path))
        ?.message;
}

/**
 * Creates a {@link SyncValidator} for one field from an object schema, so
 * that the field is also validated by cross-field refinements.
 *
 * The validator parses `values` with the field's value placed at `path`, and
 * returns the message of the first issue at (or below) `path`. Issues of
 * other fields are ignored. Pass the values the schema depends on as
 * validator dependencies so the field revalidates when they change.
 *
 * Zod skips object-level refinements while any value has the wrong type.
 * Failed checks such as `.min()` don't prevent them from running.
 *
 * Use {@link zodSchemaValidatorAsync} for schemas with async refinements or
 * transforms.
 *
 * @example
 * const values = { password: form.password.value, confirm: form.confirm.value };
 *
 * validation={{
 *   onChange: {
 *     validator: zodSchemaValidator(schema, values, "confirm"),
 *     dependencies: [values.password],
 *   },
 * }}
 */
export function zodSchemaValidator<V>(
  schema: Pick<ZodLikeSchema<V>, "safeParse">,
  values: V,
  path: ZodSchemaPath,
): SyncValidator<unknown> {
  const fieldPath = toPath(path);
  return (value) =>
    issueMessageAt(
      schema.safeParse(setAtPath(values, fieldPath, value) as V),
      fieldPath,
    );
}

/**
 * Async version of {@link zodSchemaValidator}, supporting async refinements
 * and transforms.
 *
 * @example
 * validation={{ onBlurAsync: zodSchemaValidatorAsync(schema, values, "username") }}
 */
export function zodSchemaValidatorAsync<V>(
  schema: Pick<ZodLikeSchema<V>, "safeParseAsync">,
  values: V,
  path: ZodSchemaPath,
): AsyncValidator<unknown> {
  const fieldPath = toPath(path);
  return async (value) =>
    issueMessageAt(
      await schema.safeParseAsync(setAtPath(values, fieldPath, value) as V),
      fieldPath,
    );
}
