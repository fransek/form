import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { focusFirstError } from "./focus-first-error";
import { computeAggregate, EMPTY_AGGREGATE } from "./form-aggregate";
import {
  FieldHooks,
  FieldMap,
  FormContext,
  FormContextValue,
} from "./form-context";
import { FieldFlags, FormAggregateState, FormProps } from "./types";

/**
 * A form component that provides context for coordinating field validation.
 *
 * Wraps a native `<form>` element. On submit it validates every registered
 * field and calls `onSubmit` only if they all pass. If a field is invalid once
 * `onSubmit` settles (e.g. because it applied server errors with
 * {@link setErrorMessage}), the first one is
 * focused.
 */
export function Form({
  onSubmit,
  validationMode,
  debounceMs,
  skipAsyncValidationOnSubmit,
  focusFirstError: shouldFocusFirstError = true,
  scrollOffset = 100,
  ...props
}: FormProps) {
  const fieldsRef = useRef<FieldMap>(new Map());
  const flagsRef = useRef<Map<string, FieldFlags>>(new Map());
  const isSubmittingRef = useRef(false);
  const listenersRef = useRef<Set<() => void>>(new Set());
  const snapshotRef = useRef<FormAggregateState>(EMPTY_AGGREGATE);

  const emit = useCallback(() => {
    snapshotRef.current = computeAggregate(
      flagsRef.current,
      isSubmittingRef.current,
    );
    listenersRef.current.forEach((listener) => listener());
  }, []);

  const subscribe = useCallback((listener: () => void) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const getAggregateSnapshot = useCallback(() => snapshotRef.current, []);

  const setIsSubmitting = useCallback(
    (value: boolean) => {
      if (isSubmittingRef.current === value) return;
      isSubmittingRef.current = value;
      emit();
    },
    [emit],
  );

  const reportFieldState = useCallback(
    (id: string, flags: FieldFlags) => {
      const prev = flagsRef.current.get(id);
      if (
        prev &&
        prev.isValid === flags.isValid &&
        prev.isTouched === flags.isTouched &&
        prev.isDirty === flags.isDirty &&
        prev.isValidating === flags.isValidating
      ) {
        return;
      }
      flagsRef.current.set(id, flags);
      emit();
    },
    [emit],
  );

  const registerField = useCallback((id: string, hooks: FieldHooks) => {
    fieldsRef.current.set(id, hooks);
  }, []);

  const deregisterField = useCallback(
    (id: string) => {
      fieldsRef.current.delete(id);
      if (flagsRef.current.delete(id)) {
        emit();
      }
    },
    [emit],
  );

  const pendingFocusRef = useRef(false);
  const [focusRequest, setFocusRequest] = useState(0);

  const getFields = useCallback(
    () => Array.from(fieldsRef.current.values()),
    [],
  );

  /**
   * Runs submit-time validation on every registered field, applies the
   * results and focuses the first invalid field. Returns whether all fields
   * are valid.
   */
  const validateFields = useCallback(async () => {
    const validationResults = await Promise.all(
      getFields().map((field) => field.validate()),
    );

    // Commit even when everything passed, so that stale errors are
    // cleared and the fields are marked touched before `onSubmit` runs.
    const results = getFields().map((field) => ({
      isValid: field.commit(),
      element: field.getFocusElement(),
    }));

    const isValid = validationResults.every(Boolean);
    if (!isValid && shouldFocusFirstError) {
      focusFirstError(results, scrollOffset);
    }
    return isValid;
  }, [getFields, shouldFocusFirstError, scrollOffset]);

  const validate = useCallback(async () => {
    // A submit in progress is already validating the fields.
    if (isSubmittingRef.current) {
      return false;
    }
    return validateFields();
  }, [validateFields]);

  const handleSubmit = useCallback(
    async (event: React.SubmitEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (isSubmittingRef.current) {
        return;
      }
      setIsSubmitting(true);

      try {
        if (!(await validateFields())) {
          return;
        }

        await onSubmit?.(event);

        if (shouldFocusFirstError) {
          // Errors set by `onSubmit` only reach the fields once the
          // parent re-renders, so focus after the next commit.
          pendingFocusRef.current = true;
          setFocusRequest((count) => count + 1);
        }
      } finally {
        setIsSubmitting(false);
      }
    },
    [onSubmit, validateFields, setIsSubmitting, shouldFocusFirstError],
  );

  useEffect(() => {
    if (!pendingFocusRef.current) {
      return;
    }
    pendingFocusRef.current = false;
    focusFirstError(
      getFields().map((field) => ({
        isValid: field.isValid(),
        element: field.getFocusElement(),
      })),
      scrollOffset,
    );
  }, [focusRequest, getFields, scrollOffset]);

  const contextValue = useMemo<FormContextValue>(
    () => ({
      registerField,
      deregisterField,
      reportFieldState,
      subscribe,
      getAggregateSnapshot,
      validate,
      validationMode,
      debounceMs,
      skipAsyncValidationOnSubmit,
    }),
    [
      registerField,
      deregisterField,
      reportFieldState,
      subscribe,
      getAggregateSnapshot,
      validate,
      validationMode,
      debounceMs,
      skipAsyncValidationOnSubmit,
    ],
  );

  return (
    <FormContext.Provider value={contextValue}>
      <form onSubmit={handleSubmit} {...props} />
    </FormContext.Provider>
  );
}
