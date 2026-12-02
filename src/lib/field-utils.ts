import { useCallback, useInsertionEffect, useRef } from "react";
import {
  AsyncValidator,
  SyncValidator,
  Validation,
  ValidationHook,
} from "./types";

export type DependencyValidationHook =
  | "onChange"
  | "onBlur"
  | "onChangeAsync"
  | "onBlurAsync";

export type DependenciesByHook = Partial<
  Record<DependencyValidationHook, readonly unknown[]>
>;

const DEPENDENCY_VALIDATION_HOOKS: DependencyValidationHook[] = [
  "onChange",
  "onBlur",
  "onChangeAsync",
  "onBlurAsync",
];

function haveDependenciesChanged(
  previous: readonly unknown[],
  next: readonly unknown[],
) {
  return (
    previous.length !== next.length ||
    previous.some((dependency, index) => !Object.is(dependency, next[index]))
  );
}

/**
 * {@link Validation} with every hook normalized to a plain validator function,
 * and the dependencies of each hook collected separately.
 */
export interface ResolvedValidation<T> {
  onChange?: SyncValidator<T>;
  onChangeAsync?: AsyncValidator<T>;
  onBlur?: SyncValidator<T>;
  onBlurAsync?: AsyncValidator<T>;
  onSubmit?: SyncValidator<T>;
  onSubmitAsync?: AsyncValidator<T>;
  dependencies: DependenciesByHook;
}

function resolveHook<V extends (...args: never[]) => unknown>(
  hook: ValidationHook<V> | undefined,
): { validator?: V; dependencies?: readonly unknown[] } {
  if (typeof hook === "function") {
    return { validator: hook };
  }
  return { validator: hook?.validator, dependencies: hook?.dependencies };
}

export function resolveValidation<T>(
  validation: Validation<T> | undefined,
): ResolvedValidation<T> {
  const onChange = resolveHook(validation?.onChange);
  const onChangeAsync = resolveHook(validation?.onChangeAsync);
  const onBlur = resolveHook(validation?.onBlur);
  const onBlurAsync = resolveHook(validation?.onBlurAsync);

  return {
    onChange: onChange.validator,
    onChangeAsync: onChangeAsync.validator,
    onBlur: onBlur.validator,
    onBlurAsync: onBlurAsync.validator,
    onSubmit: validation?.onSubmit,
    onSubmitAsync: validation?.onSubmitAsync,
    dependencies: {
      onChange: onChange.dependencies,
      onChangeAsync: onChangeAsync.dependencies,
      onBlur: onBlur.dependencies,
      onBlurAsync: onBlurAsync.dependencies,
    },
  };
}

export function getChangedDependencyHooks(
  previous: DependenciesByHook,
  current: DependenciesByHook,
): DependencyValidationHook[] {
  return DEPENDENCY_VALIDATION_HOOKS.filter((hook) => {
    const previousDependencies = previous[hook];
    const currentDependencies = current[hook];

    return Boolean(
      previousDependencies &&
      currentDependencies &&
      haveDependenciesChanged(previousDependencies, currentDependencies),
    );
  });
}

export function getSyncValidationError<T>(
  value: T,
  validators: Array<((value: T) => React.ReactNode) | undefined>,
) {
  for (const validator of validators) {
    const error = validator?.(value);
    if (error) {
      return error;
    }
  }
}

export async function getAsyncValidationError<T>(
  value: T,
  validators: Array<((value: T) => Promise<React.ReactNode>) | undefined>,
) {
  const errors = await Promise.all(
    validators.map((validator) => validator?.(value)),
  );
  return errors.find(Boolean);
}

export function getSyncValidators<T>(
  changedHooks: DependencyValidationHook[],
  validation: ResolvedValidation<T>,
) {
  return [
    changedHooks.includes("onChange") ? validation.onChange : undefined,
    changedHooks.includes("onBlur") ? validation.onBlur : undefined,
  ];
}

export function getAsyncValidators<T>(
  changedHooks: DependencyValidationHook[],
  validation: ResolvedValidation<T>,
) {
  return [
    changedHooks.includes("onChangeAsync")
      ? validation.onChangeAsync
      : undefined,
    changedHooks.includes("onBlurAsync") ? validation.onBlurAsync : undefined,
  ];
}

/**
 * Returns a function with a stable identity that always calls the latest
 * `callback`. Meant for event handlers, which are not called during render.
 */
export function useStableCallback<A extends unknown[], R>(
  callback: (...args: A) => R,
): (...args: A) => R {
  const callbackRef = useRef(callback);
  // Insertion effects run before layout effects and event handlers, so the
  // latest callback is in place by the time anything can call it.
  useInsertionEffect(() => {
    callbackRef.current = callback;
  });
  return useCallback((...args: A) => callbackRef.current(...args), []);
}
