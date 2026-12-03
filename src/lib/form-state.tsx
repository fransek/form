import { useSyncExternalStore } from "react";
import { useFormContext } from "./form-context";
import { FormAggregateState, FormStateProps } from "./types";

/**
 * Reactively computes the aggregate state of a {@link Form} and exposes it to
 * its children via a render prop.
 *
 * Must be rendered inside a {@link Form}. Re-renders whenever any field's
 * `isValid`, `isTouched`, `isDirty`, or `isValidating` changes, or when the
 * form's `isSubmitting` state changes.
 *
 * @example
 * ```tsx
 * <Form onSubmit={...}>
 *   <Field ... />
 *   <FormState>
 *     {({ canSubmit, isSubmitting }) => (
 *       <button type="submit" disabled={!canSubmit}>
 *         {isSubmitting ? "Submitting…" : "Submit"}
 *       </button>
 *     )}
 *   </FormState>
 * </Form>
 * ```
 */
export function FormState({ children }: FormStateProps) {
  return children(useFormState());
}

/**
 * Hook version of {@link FormState}. Returns the aggregate state of the
 * surrounding {@link Form}.
 *
 * Must be called inside a {@link Form}. Re-renders the component only when
 * the aggregate state changes.
 *
 * @example
 * ```tsx
 * function SubmitButton() {
 *   const { canSubmit, isSubmitting } = useFormState();
 *   return (
 *     <button type="submit" disabled={!canSubmit}>
 *       {isSubmitting ? "Submitting…" : "Submit"}
 *     </button>
 *   );
 * }
 * ```
 */
export function useFormState(): FormAggregateState {
  const { subscribe, getAggregateSnapshot } = useFormContext();
  return useSyncExternalStore(
    subscribe,
    getAggregateSnapshot,
    getAggregateSnapshot,
  );
}
