import {
  ReactNode,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useReducer,
  useRef,
} from "react";
import {
  DependenciesByHook,
  DependencyValidationHook,
  getAsyncValidationError,
  getAsyncValidators,
  getChangedDependencyHooks,
  getSyncValidationError,
  getSyncValidators,
  resolveValidation,
  useStableCallback,
} from "./field-utils";
import { useFormContext } from "./form-context";
import {
  FieldProps,
  FieldRenderProps,
  FieldState,
  UseFieldOptions,
} from "./types";
import { shouldValidate } from "./validation";
import {
  shouldValidateChangeOnBlur,
  shouldValidateOnBlur,
  shouldValidateOnChange,
  validateFieldState,
} from "./validation-mode";

/**
 * A headless form field component that manages validation state using a render prop pattern.
 *
 * Connects to a parent {@link Form} for submit validation coordination.
 * Passes current field state and event handlers to the `children` render function.
 * Equivalent to calling {@link useField} and rendering the result.
 */
export function Field<T>({ children, ...options }: FieldProps<T>) {
  return children(useField(options));
}

/**
 * Hook version of {@link Field}. Manages the validation lifecycle of a field
 * whose state you own, and returns the field state together with the event
 * handlers to wire up to your input.
 *
 * Connects to a parent {@link Form} for submit validation coordination.
 *
 * @example
 * ```tsx
 * const { value, handleChange, handleBlur, focusRef } = useField({
 *   state,
 *   onChange: setState,
 *   validation: { onChange: required },
 * });
 * return (
 *   <input
 *     value={value}
 *     onChange={(e) => handleChange(e.target.value)}
 *     onBlur={handleBlur}
 *     ref={focusRef}
 *   />
 * );
 * ```
 */
export function useField<T>(options: UseFieldOptions<T>): FieldRenderProps<T> {
  const {
    registerField,
    deregisterField,
    reportFieldState,
    validationMode: formValidationMode,
    debounceMs: formDebounceMs,
    skipAsyncValidationOnSubmit: formSkipAsyncValidationOnSubmit,
  } = useFormContext();

  const {
    state,
    onChange,
    validation: validationProp,
    debounceMs = formDebounceMs ?? 500,
    validationMode = formValidationMode ?? "touchedAndDirty",
    skipAsyncValidationOnSubmit = formSkipAsyncValidationOnSubmit ?? false,
  } = options;

  const validation = useMemo(
    () => resolveValidation(validationProp),
    [validationProp],
  );

  const stateRef = useRef(state);
  const validationTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const validationIdRef = useRef(0);
  const isValidatingOnBlurRef = useRef(false);
  const isValidatingOnChangeRef = useRef(false);
  const previousDependenciesRef = useRef<DependenciesByHook>(
    validation.dependencies,
  );
  const pendingValidationRef = useRef<FieldState<T> | null>(null);
  const focusElementRef = useRef<HTMLElement | null>(null);
  const id = useId();
  const validationRef = useRef(validation);
  const skipAsyncValidationOnSubmitRef = useRef(skipAsyncValidationOnSubmit);

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [, rerender] = useReducer((count: number) => count + 1, 0);

  // Stable, so that an inline `onChange` prop doesn't change the identity of
  // the handlers below or rerun the dependency validation effect.
  const updateState = useCallback((overrides: Partial<FieldState<T>>) => {
    const next = { ...stateRef.current, ...overrides };
    // Move the ref on right away, so that several updates in one event build on
    // each other instead of all starting from the last rendered state.
    stateRef.current = next;
    onChangeRef.current(next);
    // The next render resets the ref to the parent's state. Make sure there is
    // one even if the parent ignores the update.
    rerender();
  }, []);

  const updateStateRef = useRef(updateState);

  stateRef.current = state;
  validationRef.current = validation;
  updateStateRef.current = updateState;
  skipAsyncValidationOnSubmitRef.current = skipAsyncValidationOnSubmit;

  useEffect(() => {
    async function validateField() {
      // Submit-time validation supersedes any pending or in-flight
      // change validation; their results will be discarded.
      clearValidationTimeout();
      isValidatingOnChangeRef.current = false;
      validationIdRef.current++;
      pendingValidationRef.current = await validateFieldState<T>(
        stateRef.current,
        validationRef.current,
        skipAsyncValidationOnSubmitRef.current,
      );
      return pendingValidationRef.current.isValid;
    }

    function commit() {
      const pending = pendingValidationRef.current;
      if (!pending) {
        return stateRef.current.isValid;
      }
      pendingValidationRef.current = null;
      // Apply only the validation result on top of the current state, so
      // values entered while validation was pending are not reverted.
      updateStateRef.current({
        errorMessage: pending.errorMessage,
        isValid: pending.isValid,
        isTouched: pending.isTouched,
        isDirty: pending.isDirty,
        isValidating:
          isValidatingOnChangeRef.current || isValidatingOnBlurRef.current,
      });
      return pending.isValid;
    }

    function getFocusElement() {
      return focusElementRef.current;
    }

    function isValid() {
      return stateRef.current.isValid;
    }

    registerField(id, {
      getFocusElement,
      isValid,
      validate: validateField,
      commit,
    });

    return () => {
      deregisterField(id);
    };
  }, [id, registerField, deregisterField]);

  useEffect(() => {
    reportFieldState?.(id, {
      isValid: state.isValid,
      isTouched: state.isTouched,
      isDirty: state.isDirty,
      isValidating: state.isValidating,
    });
  }, [
    reportFieldState,
    id,
    state.isValid,
    state.isTouched,
    state.isDirty,
    state.isValidating,
  ]);

  function clearValidationTimeout() {
    if (!validationTimeoutRef.current) {
      return;
    }
    clearTimeout(validationTimeoutRef.current);
    validationTimeoutRef.current = null;
    isValidatingOnChangeRef.current = false;
  }

  /**
   * Resets `isValidating` when no validation that could still update the
   * field is in flight, e.g. after a superseded async result is discarded.
   */
  function settleIsValidating() {
    if (
      stateRef.current.isValidating &&
      !isValidatingOnChangeRef.current &&
      !isValidatingOnBlurRef.current
    ) {
      updateStateRef.current({ isValidating: false });
    }
  }

  useEffect(() => {
    function getChangedHooks() {
      const currentDependenciesByHook = validation.dependencies;
      const previousDependenciesByHook = previousDependenciesRef.current;
      previousDependenciesRef.current = currentDependenciesByHook;
      const changedHooks = getChangedDependencyHooks(
        previousDependenciesByHook,
        currentDependenciesByHook,
      );
      return changedHooks;
    }

    async function runDependencyValidation(
      changedHooks: DependencyValidationHook[],
    ) {
      const value = stateRef.current.value;
      const currentValidation = ++validationIdRef.current;
      // Any in-flight change validation is superseded by this run.
      isValidatingOnChangeRef.current = false;
      const syncValidators = getSyncValidators<T>(changedHooks, validation);
      const asyncValidators = getAsyncValidators<T>(changedHooks, validation);
      const hasSyncValidators = syncValidators.some(Boolean);
      const hasAsyncValidators = asyncValidators.some(Boolean);

      if (!hasSyncValidators && !hasAsyncValidators) {
        return;
      }

      const errorMessage = getSyncValidationError(value, syncValidators);
      const willValidateAsync = Boolean(!errorMessage && hasAsyncValidators);

      if (willValidateAsync && validationTimeoutRef.current) {
        clearValidationTimeout();
      }

      updateState({
        errorMessage,
        isValid: !errorMessage,
        isValidating: willValidateAsync,
      });

      if (!willValidateAsync) {
        return;
      }

      isValidatingOnChangeRef.current = true;
      const asyncErrorMessage = await getAsyncValidationError(
        value,
        asyncValidators,
      );

      if (currentValidation !== validationIdRef.current) {
        settleIsValidating();
        return;
      }

      isValidatingOnChangeRef.current = false;
      updateState({
        errorMessage: asyncErrorMessage,
        isValid: !asyncErrorMessage,
        isValidating: isValidatingOnBlurRef.current,
      });
    }

    const changedHooks = getChangedHooks();

    if (changedHooks.length === 0) {
      return;
    }

    if (!shouldValidate(stateRef.current, validationMode)) {
      return;
    }
    void runDependencyValidation(changedHooks);
  }, [validation, validationMode, updateState]);

  useEffect(() => {
    return () => {
      if (validationTimeoutRef.current) {
        clearTimeout(validationTimeoutRef.current);
      }
    };
  }, []);

  function validateOnChange(value: T) {
    const errorMessage = validation.onChange?.(value);
    const willValidateAsync = Boolean(
      validation.onChangeAsync && !errorMessage,
    );

    updateState({
      value,
      errorMessage,
      isDirty: true,
      isValid: !errorMessage,
      isValidating: willValidateAsync,
    });

    return willValidateAsync;
  }

  function validateOnChangeAsync(value: T, currentValidation: number) {
    isValidatingOnChangeRef.current = true;
    validationTimeoutRef.current = setTimeout(async () => {
      const asyncErrorMessage = await validation.onChangeAsync?.(value);

      if (currentValidation !== validationIdRef.current) {
        settleIsValidating();
        return;
      }

      isValidatingOnChangeRef.current = false;
      updateState({
        errorMessage: asyncErrorMessage,
        isValid: !asyncErrorMessage,
        isValidating: isValidatingOnBlurRef.current,
      });
    }, debounceMs);
  }

  function handleChangeImpl(value: T) {
    if (validationTimeoutRef.current) {
      clearValidationTimeout();
    }

    const currentValidation = ++validationIdRef.current;

    if (shouldValidateOnChange(stateRef.current, validationMode)) {
      const willValidateAsync = validateOnChange(value);

      if (willValidateAsync) {
        validateOnChangeAsync(value, currentValidation);
      }
    } else {
      updateState({
        value,
        isDirty: true,
        isValidating: false,
      });
    }
  }

  function validateOnBlur() {
    let errorMessage =
      stateRef.current.errorMessage ||
      validation.onBlur?.(stateRef.current.value);

    if (
      !errorMessage &&
      shouldValidateChangeOnBlur(stateRef.current, validationMode) &&
      validation.onChange
    ) {
      errorMessage = validation.onChange(stateRef.current.value);
    }
    return errorMessage;
  }

  async function validateOnBlurAsync(errorMessage: ReactNode) {
    // Has to be checked before the update below marks the field as touched.
    const willValidateChange = shouldValidateChangeOnBlur(
      stateRef.current,
      validationMode,
    );

    isValidatingOnBlurRef.current = true;
    updateState({ isValidating: true, isTouched: true });

    const asyncValidations: Promise<React.ReactNode>[] = [];

    if (validation.onBlurAsync) {
      asyncValidations.push(validation.onBlurAsync(stateRef.current.value));
    }

    if (willValidateChange && validation.onChangeAsync) {
      asyncValidations.push(validation.onChangeAsync(stateRef.current.value));
    }

    const [blurError, changeError] = await Promise.all(asyncValidations);
    errorMessage = blurError || changeError;
    return errorMessage;
  }

  async function handleBlurImpl() {
    if (!shouldValidateOnBlur(stateRef.current, validationMode)) {
      updateState({ isTouched: true });
      return;
    }

    const currentValidation = validationIdRef.current;

    let errorMessage = validateOnBlur();

    if (!errorMessage && (validation.onBlurAsync || validation.onChangeAsync)) {
      errorMessage = await validateOnBlurAsync(errorMessage);
    }

    isValidatingOnBlurRef.current = false;

    if (errorMessage && validationTimeoutRef.current) {
      clearValidationTimeout();
    }

    if (currentValidation !== validationIdRef.current) {
      updateState({
        isTouched: true,
        isValidating: isValidatingOnChangeRef.current,
      });
      return;
    }

    updateState({
      errorMessage,
      isTouched: true,
      isValid: !errorMessage,
      isValidating: isValidatingOnChangeRef.current,
    });
  }

  // The handlers keep the same identity across renders, so they can be
  // passed to memoized components, while always running the latest logic.
  const handleChange = useStableCallback(handleChangeImpl);
  const handleBlur = useStableCallback(handleBlurImpl);

  const focusRef = useCallback((el: HTMLElement | null) => {
    focusElementRef.current = el;
  }, []);

  return {
    ...state,
    handleChange,
    handleBlur,
    focusRef,
  };
}
