import {
  ReactNode,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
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
} from "./field-utils";
import { useFormContext } from "./form-context";
import { FieldProps, FieldState } from "./types";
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
 */
export function Field<T>(props: FieldProps<T>) {
  const {
    registerField,
    deregisterField,
    reportFieldState,
    validationMode: formValidationMode,
    debounceMs: formDebounceMs,
    skipAsyncValidationOnSubmit: formSkipAsyncValidationOnSubmit,
  } = useFormContext();

  const {
    children,
    state,
    submitError,
    onChange,
    validation: validationProp,
    debounceMs = formDebounceMs ?? 500,
    validationMode = formValidationMode ?? "touchedAndDirty",
    skipAsyncValidationOnSubmit = formSkipAsyncValidationOnSubmit ?? false,
  } = props;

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

  const updateState = useCallback(
    (overrides: Partial<FieldState<T>>) => {
      onChange({ ...stateRef.current, ...overrides });
    },
    [onChange],
  );

  const updateStateRef = useRef(updateState);

  // Hides `submitError` once the value changes. Cleared after the form's
  // `onSubmit` settles, so a new (or repeated) submit error is shown.
  const [isSubmitErrorDismissed, setIsSubmitErrorDismissed] = useState(false);
  if (!submitError && isSubmitErrorDismissed) {
    setIsSubmitErrorDismissed(false);
  }
  const activeSubmitError = isSubmitErrorDismissed ? undefined : submitError;
  const isValidWithSubmitError = state.isValid && !activeSubmitError;
  const isValidWithSubmitErrorRef = useRef(isValidWithSubmitError);
  const hasActiveSubmitErrorRef = useRef(Boolean(activeSubmitError));

  stateRef.current = state;
  isValidWithSubmitErrorRef.current = isValidWithSubmitError;
  hasActiveSubmitErrorRef.current = Boolean(activeSubmitError);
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
      return isValidWithSubmitErrorRef.current;
    }

    function restoreSubmitError() {
      setIsSubmitErrorDismissed(false);
    }

    registerField(id, {
      getFocusElement,
      isValid,
      validate: validateField,
      commit,
      restoreSubmitError,
    });

    return () => {
      deregisterField(id);
    };
  }, [id, registerField, deregisterField]);

  useEffect(() => {
    reportFieldState?.(id, {
      isValid: isValidWithSubmitError,
      isTouched: state.isTouched,
      isDirty: state.isDirty,
      isValidating: state.isValidating,
    });
  }, [
    reportFieldState,
    id,
    isValidWithSubmitError,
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

  function handleChange(value: T) {
    if (hasActiveSubmitErrorRef.current) {
      setIsSubmitErrorDismissed(true);
    }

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
    isValidatingOnBlurRef.current = true;
    updateState({ isValidating: true, isTouched: true });

    const asyncValidations: Promise<React.ReactNode>[] = [];

    if (validation.onBlurAsync) {
      asyncValidations.push(validation.onBlurAsync(stateRef.current.value));
    }

    if (
      shouldValidateChangeOnBlur(stateRef.current, validationMode) &&
      validation.onChangeAsync
    ) {
      asyncValidations.push(validation.onChangeAsync(stateRef.current.value));
    }

    const [blurError, changeError] = await Promise.all(asyncValidations);
    errorMessage = blurError || changeError;
    return errorMessage;
  }

  async function handleBlur() {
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

  const focusRef = (el: HTMLElement | null) => {
    focusElementRef.current = el;
  };

  return children({
    ...state,
    errorMessage: state.errorMessage || activeSubmitError,
    isValid: isValidWithSubmitError,
    handleChange,
    handleBlur,
    focusRef,
  });
}
