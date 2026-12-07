import React from "react";

/** Represents the state of a single form field. */
export interface FieldState<T> {
  /** The current value of the field. */
  value: T;
  /** The error message for the field. */
  errorMessage: React.ReactNode;
  /** Whether the field has been touched by the user. */
  isTouched: boolean;
  /** Whether the value of the field has been changed by the user. */
  isDirty: boolean;
  /** Whether the field is valid. */
  isValid: boolean;
  /** Whether the field is currently being validated. */
  isValidating: boolean;
}

/** The subset of {@link FieldState} flags the form aggregates reactively. */
export interface FieldFlags {
  /** Whether the field has been touched by the user. */
  isTouched: boolean;
  /** Whether the value of the field has been changed by the user. */
  isDirty: boolean;
  /** Whether the field is valid. */
  isValid: boolean;
  /** Whether the field is currently being validated. */
  isValidating: boolean;
}

/** Aggregate state computed across all registered fields of a {@link Form}. */
export interface FormAggregateState {
  /** Whether every registered field is valid. `true` when there are no fields. */
  isValid: boolean;
  /** Whether at least one field has been touched. */
  isTouched: boolean;
  /** Whether at least one field value has been changed. */
  isDirty: boolean;
  /** Whether at least one field is currently being validated. */
  isValidating: boolean;
  /** Whether the form's `onSubmit` handler is currently running. */
  isSubmitting: boolean;
  /** Whether the form is valid and not currently submitting or validating. */
  canSubmit: boolean;
}

/** The value returned by {@link useForm}. */
export interface UseFormResult {
  /**
   * Validates every mounted field of the form like a submit does, without
   * calling `onSubmit`. Resolves with whether all fields are valid.
   */
  validate: () => Promise<boolean>;
}

/** Props for the {@link FormState} component. */
export interface FormStateProps {
  /** Render function that receives the aggregate form state. */
  children: (state: FormAggregateState) => React.ReactNode;
}

/** Props passed to the render function of a {@link Field} component. */
export interface FieldRenderProps<T> extends FieldState<T> {
  /** Callback to update the field value. Should be called when the input value changes. */
  handleChange: (value: T) => void;
  /** Callback to mark the field as touched. Should be called when the input loses focus. */
  handleBlur: () => void;
  /**
   * Ref callback to attach to the element that should receive focus when the
   * field has an error on submit (e.g. the input, or the first radio of a group).
   */
  focusRef: (el: HTMLElement | null) => void;
}

/**
 * A validator paired with external values it depends on. When any of the
 * `dependencies` change (compared with `Object.is`), the validator reruns even
 * if the field value itself stays the same.
 */
export interface ValidatorWithDependencies<V> {
  /** The validator function. */
  validator: V;
  /** External values that should trigger revalidation when they change. */
  dependencies: readonly unknown[];
}

export type SyncValidatorWithDependencies<T> = ValidatorWithDependencies<
  SyncValidator<T>
>;

export type AsyncValidatorWithDependencies<T> = ValidatorWithDependencies<
  AsyncValidator<T>
>;

/**
 * A validator, either as a plain function or paired with dependencies via
 * {@link ValidatorWithDependencies}.
 */
export type ValidationHook<V> = V | ValidatorWithDependencies<V>;

/** Validator functions to run on different field events. */
export interface Validation<T> {
  /** Synchronous validator to run when the field value changes. */
  onChange?: ValidationHook<SyncValidator<T>>;
  /** Asynchronous validator to run when the field value changes (debounced). */
  onChangeAsync?: ValidationHook<AsyncValidator<T>>;
  /** Synchronous validator to run when the field loses focus. */
  onBlur?: ValidationHook<SyncValidator<T>>;
  /** Asynchronous validator to run when the field loses focus. */
  onBlurAsync?: ValidationHook<AsyncValidator<T>>;
  /** Synchronous validator to run when the form is submitted. */
  onSubmit?: SyncValidator<T>;
  /** Asynchronous validator to run when the form is submitted. */
  onSubmitAsync?: AsyncValidator<T>;
}

/**
 * Specifies when validation errors are displayed.
 *
 * - `"touched"` — Show errors after the field has been focused and blurred.
 * - `"dirty"` — Show errors after the field value has been changed.
 * - `"touchedAndDirty"` — Show errors only after the field has been both touched and changed.
 * - `"touchedOrDirty"` — Show errors after the field has been either touched or changed.
 */
export type ValidationMode =
  | "touched"
  | "dirty"
  | "touchedAndDirty"
  | "touchedOrDirty";

/** Props for the {@link Field} component. */
export interface FieldProps<T> {
  /** The current state of the field, created with {@link createFieldState}. */
  state: FieldState<T>;
  /** Render function that receives field state and event handlers. */
  children: (props: FieldRenderProps<T>) => React.ReactNode;
  /** Callback invoked with the updated field state whenever the state changes. */
  onChange: (newState: FieldState<T>) => void;
  /** Validator functions to run on various field events. */
  validation?: Validation<T>;
  /** Overrides the validation mode set on the parent {@link Form}. Defaults to `"touchedAndDirty"`. */
  validationMode?: ValidationMode;
  /** Debounce delay in milliseconds for async validators. Overrides the value set on the parent {@link Form}. Defaults to `500`. */
  debounceMs?: number;
  /** If `true`, submit-time validation skips `onChangeAsync` and `onBlurAsync` for this field. */
  skipAsyncValidationOnSubmit?: boolean;
}

/** Options for the {@link useField} hook: the {@link FieldProps} without `children`. */
export type UseFieldOptions<T> = Omit<FieldProps<T>, "children">;

/** A synchronous validator function. Returns an error message if validation fails, or a falsy value if it passes. */
export type SyncValidator<T> = (value: T) => React.ReactNode;
/** An asynchronous validator function. Resolves with an error message if validation fails, or a falsy value if it passes. */
export type AsyncValidator<T> = (value: T) => Promise<React.ReactNode>;
/** A synchronous or asynchronous validator function. */
export type Validator<T> = SyncValidator<T> | AsyncValidator<T>;

/** Props for the {@link Form} component. */
export interface FormProps extends Omit<
  React.ComponentProps<"form">,
  "onSubmit"
> {
  /** Default validation mode applied to all fields in the form. Defaults to `"touchedAndDirty"`. */
  validationMode?: ValidationMode;
  /** Default debounce delay in milliseconds for async validators. Defaults to `500`. */
  debounceMs?: number;
  /** If `true`, submit-time validation skips `onChangeAsync` and `onBlurAsync` by default for all fields. */
  skipAsyncValidationOnSubmit?: boolean;
  /** If `true`, the first invalid field is focused after a failed submit. Defaults to `true`. */
  focusFirstError?: boolean;
  /** Offset in pixels to apply when scrolling to the first invalid field. Defaults to `100`. */
  scrollOffset?: number;
  /**
   * Called on submit only if every registered field passes validation, like a
   * native `<form>` that doesn't fire `submit` while constraint validation fails.
   * If any field is invalid, the errors are shown instead. `preventDefault` has
   * already been called on the event.
   *
   * To show errors produced while handling the submit (e.g. from the server),
   * apply them to the field states with {@link setErrorMessage}; the first field that is invalid
   * once the handler settles is focused. May be async; the form's
   * `isSubmitting` aggregate state is `true` from submit until validation and
   * the returned promise settle.
   */
  onSubmit?: (
    event: React.SubmitEvent<HTMLFormElement>,
  ) => void | Promise<void>;
}
