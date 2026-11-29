import {
  AsyncValidator,
  FieldState,
  SyncValidator,
  ValidationMode,
  Validator,
} from "./types";

/** Creates the initial state for a field with the provided value. */
export function createFieldState<T>(initialValue: T): FieldState<T> {
  return {
    value: initialValue,
    errorMessage: undefined,
    isTouched: false,
    isDirty: false,
    isValid: true,
    isValidating: false,
  };
}

/**
 * Validates the field with synchronous validators and returns the next {@link FieldState}.
 *
 * If `validationMode` blocks validation, the original state is returned unchanged.
 * When validation runs, `isDirty` and `isTouched` are set to `true`, and evaluation
 * stops at the first validator that returns a truthy error message.
 */
export function validate<T>(
  state: FieldState<T>,
  validators:
    | Array<SyncValidator<T> | undefined>
    | SyncValidator<T>
    | undefined,
  validationMode?: ValidationMode | undefined,
): FieldState<T> {
  if (!shouldValidate(state, validationMode)) {
    return state;
  }
  const _validators = Array.isArray(validators) ? validators : [validators];
  return applyValidationResult(state, chain(..._validators)(state.value));
}

/**
 * Validates the field with synchronous and/or asynchronous validators and returns the next {@link FieldState}.
 *
 * If `validationMode` blocks validation, the original state is returned unchanged.
 * When validation runs, all validators are awaited in parallel and the first truthy
 * error in validator-list order is used.
 */
export async function validateAsync<T>(
  state: FieldState<T>,
  validators: Array<Validator<T> | undefined> | Validator<T> | undefined,
  validationMode?: ValidationMode | undefined,
): Promise<FieldState<T>> {
  if (!shouldValidate(state, validationMode)) {
    return state;
  }
  const _validators = Array.isArray(validators) ? validators : [validators];
  const errorMessages = await Promise.all(
    _validators.map((validator) => validator?.(state.value)),
  );
  return applyValidationResult(state, errorMessages.find(Boolean));
}

/** Applies a validation run's first error (if any) and marks the field validated. */
function applyValidationResult<T>(
  state: FieldState<T>,
  errorMessage: React.ReactNode,
): FieldState<T> {
  return {
    ...setErrorMessage(state, errorMessage),
    isDirty: true,
    isTouched: true,
    isValidating: false,
  };
}

/**
 * Combines synchronous validators into a single {@link SyncValidator}.
 *
 * Validators run in order and the first truthy error message is returned;
 * the remaining validators are not called. `undefined` entries are skipped.
 *
 * @example
 * validation={{ onChange: chain(required, minLength(3)) }}
 */
export function chain<T>(
  ...validators: Array<SyncValidator<T> | undefined>
): SyncValidator<T> {
  return (value) => {
    for (const validator of validators) {
      const errorMessage = validator?.(value);
      if (errorMessage) {
        return errorMessage;
      }
    }
    return undefined;
  };
}

/**
 * Combines synchronous and/or asynchronous validators into a single {@link AsyncValidator}.
 *
 * Validators run sequentially in order and the first truthy error message is
 * returned; the remaining validators are not called. This makes it possible
 * to skip expensive async checks when a cheaper check already fails.
 * `undefined` entries are skipped.
 *
 * @example
 * validation={{ onBlurAsync: chainAsync(isEmail, checkAvailable) }}
 */
export function chainAsync<T>(
  ...validators: Array<Validator<T> | undefined>
): AsyncValidator<T> {
  return async (value) => {
    for (const validator of validators) {
      const errorMessage = await validator?.(value);
      if (errorMessage) {
        return errorMessage;
      }
    }
    return undefined;
  };
}

export function shouldValidate<T>(
  state: FieldState<T>,
  validationMode: ValidationMode | undefined,
) {
  return (
    validationMode === undefined ||
    (validationMode === "touched" && state.isTouched) ||
    (validationMode === "dirty" && state.isDirty) ||
    (validationMode === "touchedAndDirty" &&
      state.isTouched &&
      state.isDirty) ||
    (validationMode === "touchedOrDirty" && (state.isTouched || state.isDirty))
  );
}

/**
 * Returns the next {@link FieldState} with `errorMessage` set, e.g. to an error
 * returned by the server in the {@link Form} `onSubmit` handler.
 *
 * If `errorMessage` is truthy, the field is marked invalid, touched and dirty,
 * so the error is cleared by the next change. If it is falsy, the error is
 * cleared and the field is marked valid; the other flags are left unchanged.
 * Submit-time validation re-runs the field's validators and replaces the error,
 * so the server can re-check.
 *
 * @example
 * setFormData((prev) => ({
 *   ...prev,
 *   email: setErrorMessage(prev.email, response.errors.email),
 * }));
 */
export function setErrorMessage<T>(
  state: FieldState<T>,
  errorMessage: React.ReactNode,
): FieldState<T> {
  if (errorMessage) {
    return {
      ...state,
      errorMessage,
      isDirty: true,
      isTouched: true,
      isValid: false,
      isValidating: false,
    };
  }
  return { ...state, errorMessage: undefined, isValid: true };
}
