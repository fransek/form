import { AsyncValidator, SyncValidator } from "./types";

type SafeParseResult =
  | { success: true }
  | { success: false; error: { issues: ReadonlyArray<{ message: string }> } };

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
