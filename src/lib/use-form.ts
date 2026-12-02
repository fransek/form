import { useFormContext } from "./form-context";
import { UseFormResult } from "./types";

/**
 * Returns actions for the surrounding {@link Form}.
 *
 * `validate()` runs the same validation as submitting, on every mounted
 * field: it shows errors, focuses the first invalid field (unless
 * `focusFirstError` is `false`) and resolves with whether all fields are
 * valid. It does not call `onSubmit`. It resolves with `false` without
 * validating while a submit is in progress, and with `true` outside a
 * {@link Form}.
 *
 * @example
 * ```tsx
 * function NextButton({ onNext }: { onNext: () => void }) {
 *   const { validate } = useForm();
 *   return (
 *     <button type="button" onClick={async () => (await validate()) && onNext()}>
 *       Next
 *     </button>
 *   );
 * }
 * ```
 */
export function useForm(): UseFormResult {
  const { validate } = useFormContext();
  return { validate };
}
