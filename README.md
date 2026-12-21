# @fransek/form

Simple form management without sacrificing control.

## Installation

```bash
npm install @fransek/form
```

## Overview

`@fransek/form` is a headless form library for React. It manages field state and validation without rendering any UI — you stay in full control of markup and styling.

The entire API is three components, three hooks and six utilities:

| Export                                    | Description                                                                                                                           |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `<Form>`                                  | Wraps a `<form>`, coordinates submit-time validation across all fields                                                                |
| `<Field>`                                 | Headless field component. Manages validation lifecycle via a render prop                                                              |
| `<FormState>`                             | Reactively exposes aggregate form state (`isValid`/`isTouched`/`isDirty`/`isValidating`/`isSubmitting`/`canSubmit`) via a render prop |
| `useField(options)`                       | Hook version of `<Field>`: returns the field state and handlers instead of using a render prop                                        |
| `useFormState()`                          | Hook version of `<FormState>`: returns the aggregate form state                                                                       |
| `useForm()`                               | Returns form actions, e.g. `validate()` to validate the form without submitting it                                                    |
| `createFieldState(initialValue)`          | Creates the initial `FieldState` for a field                                                                                          |
| `validate(state, validators, mode?)`      | Runs synchronous validators outside of a `<Field>`                                                                                    |
| `validateAsync(state, validators, mode?)` | Runs async validators outside of a `<Field>`                                                                                          |
| `chain(...validators)`                    | Combines sync validators into one, returning the first error                                                                          |
| `chainAsync(...validators)`               | Combines sync/async validators into one async validator, run in order                                                                 |
| `setErrorMessage(state, errorMessage)`    | Sets or clears a field's error from outside its validators, e.g. a server error                                                       |

## Quick Start

```tsx
import { createFieldState, Field, Form } from "@fransek/form";
import { useState } from "react";

function required(value: string) {
  if (!value) return "This field is required";
}

export function MyForm() {
  const [name, setName] = useState(createFieldState(""));

  return (
    <Form
      onSubmit={() => {
        // Only called once every field is valid.
        console.log("submitted:", name.value);
      }}
    >
      <Field
        state={name}
        onChange={setName}
        validation={{ onChange: required }}
      >
        {({ value, handleChange, handleBlur, focusRef, errorMessage }) => (
          <div>
            <input
              value={value}
              onChange={(e) => handleChange(e.target.value)}
              onBlur={handleBlur}
              ref={focusRef}
            />
            {errorMessage && <p>{errorMessage}</p>}
          </div>
        )}
      </Field>

      <button type="submit">Submit</button>
    </Form>
  );
}
```

## Field State

Every field is backed by a `FieldState<T>` object. Create it with `createFieldState`:

```ts
const state = createFieldState(""); // FieldState<string>
const state = createFieldState<string | null>(null); // FieldState<string | null>
const state = createFieldState<string[]>([]); // FieldState<string[]>
```

`FieldState<T>` has the following shape:

```ts
interface FieldState<T> {
  value: T;
  errorMessage: React.ReactNode; // undefined when valid
  isTouched: boolean; // true after the field has been blurred
  isDirty: boolean; // true after the value has changed
  isValid: boolean;
  isValidating: boolean; // true while an async validator is running
}
```

## Validation

### Validators

A **synchronous validator** returns an error message (any truthy `React.ReactNode`) or a falsy value when valid:

```ts
const required = (value: string) => (!value ? "Required" : undefined);
```

An **async validator** returns a `Promise` of the same:

```ts
const checkAvailable = async (value: string) => {
  const taken = await api.check(value);
  return taken ? "Already taken" : undefined;
};
```

### Chaining validators

Each trigger takes a single validator. Use `chain` to combine several sync validators; they run in order and the first error wins:

```ts
import { chain } from "@fransek/form";

const minLength = (min: number) => (value: string) =>
  value.length < min ? `Must be at least ${min} characters` : undefined;

const usernameRules = chain(required, minLength(3));
```

Use `chainAsync` to combine sync and/or async validators into one async validator. Validators run sequentially and stop at the first error, so expensive checks are skipped when a cheaper one already fails:

```ts
import { chainAsync } from "@fransek/form";

const usernameAsync = chainAsync(required, checkAvailable);
```

### Validation triggers

Pass validators to `<Field>` via the `validation` prop. Each key maps to a different trigger:

```tsx
<Field
  state={state}
  onChange={setState}
  validation={{
    onChange: required, // sync, runs on every change
    onChangeAsync: checkAvailable, // async, debounced (default 500 ms)
    onBlur: required, // sync, runs on blur
    onBlurAsync: checkAvailable, // async, runs on blur
    onSubmit: required, // sync, runs on form submit
    onSubmitAsync: checkAvailable, // async, runs on form submit
  }}
/>
```

### Validation mode

By default, errors are shown only after the field has been both touched **and** changed (`"touchedAndDirty"`). Override this on `<Form>` or per `<Field>`:

| Mode                | When errors appear                          |
| ------------------- | ------------------------------------------- |
| `"touchedAndDirty"` | After blur **and** a value change (default) |
| `"touchedOrDirty"`  | After blur **or** a value change            |
| `"touched"`         | After blur only                             |
| `"dirty"`           | After a value change only                   |

```tsx
// Set a default for all fields
<Form validationMode="touched">

// Override for a specific field
<Field validationMode="dirty" ...>
```

### Validation dependencies

Use dependency arrays when a validator depends on values outside the field itself.
Instead of a plain function, pass `onChange`, `onChangeAsync`, `onBlur` or
`onBlurAsync` as an object with a `validator` and its `dependencies`.
Dependency arrays are explicit: they control when a field should revalidate
because related external state changed. When one of those external values
changes, the field is revalidated using the validators whose dependency arrays
changed. Validators without dependencies are passed as plain functions.

```tsx
<Field
  state={repeatPassword}
  onChange={setRepeatPassword}
  validation={{
    onChange: {
      validator: (value) =>
        value !== password.value ? "Passwords do not match" : undefined,
      dependencies: [password.value],
    },
  }}
>
  {(props) => (
    <input
      value={props.value}
      onChange={(e) => props.handleChange(e.target.value)}
      onBlur={props.handleBlur}
      ref={props.focusRef}
    />
  )}
</Field>
```

In this example, changing `password` reruns the repeat-password check even when
the repeat-password field value itself stays the same.

## Form

`<Form>` is a thin wrapper around `<form>` that provides context to child fields and coordinates submit-time validation.

```tsx
<Form
  onSubmit={async () => {
    const response = await save(formData);
    // see Server-side errors below
  }}
  validationMode="touchedAndDirty" // default for all fields
  debounceMs={500} // default async debounce for all fields
  skipAsyncValidationOnSubmit // optional default for all fields
  focusFirstError // focus the first invalid field (default true)
  scrollOffset={100} // distance from the top of the scroll container when focusing (default 100)
>
  <Field state={formData.email} onChange={/* ... */}>
    {/* ... */}
  </Field>
</Form>
```

On submit, `<Form>` calls `event.preventDefault()` and validates every
registered field using its `onChange`, `onBlur`, and `onSubmit` validators. By
default it also runs `onChangeAsync` and `onBlurAsync`; set
`skipAsyncValidationOnSubmit` on `<Form>` (default for all fields) or on a
specific `<Field>` to skip those two async hooks during submit validation.
`onSubmitAsync` still runs. Pass a validator as `{ validator, dependencies }`
whenever it also depends on external state and should be revalidated when that
state changes.

- If any field is invalid, the errors are shown, the first invalid field is
  focused, and `onSubmit` is **not** called.
- Otherwise the validation results are applied and `onSubmit` is called with
  the submit event.

Like a native `<form>`, which doesn't fire `submit` while constraint validation
fails, `onSubmit` only runs when the form is valid.

### Server-side errors

Errors from the server (or any other check done while handling the submit)
go into the field state you already own. Set them with `setErrorMessage`, which
returns the next `FieldState`:

```tsx
<Form
  onSubmit={async () => {
    const response = await save(formData);
    if (!response.ok) {
      setFormData((prev) => ({
        ...prev,
        email: setErrorMessage(prev.email, response.errors.email),
      }));
    }
  }}
>
  <Field state={formData.email} onChange={/* ... */}>
    {/* ... */}
  </Field>
</Form>
```

`setErrorMessage(state, errorMessage)`:

- with an error, marks the field invalid (also in
  [aggregate state](#aggregate-form-state)), touched and dirty, so the error is
  shown and the next change replaces it with the result of the field's own
  validation;
- with a falsy value, clears the error and marks the field valid, leaving the
  other flags unchanged.

Submit-time validation re-runs the field's validators and replaces a server
error, so submitting again calls `onSubmit` and the server can re-check.

For list items, key the server errors by each item's id rather than its index,
so errors stay with their row if the list changes while the request is in
flight.

Once `onSubmit` settles, `<Form>` focuses the first invalid field (unless
`focusFirstError` is `false`).

When focusing an invalid field, `<Form>` scrolls it to `scrollOffset` pixels
below the top of its nearest scroll container, such as a modal or a scrollable
panel, or of the window if it has none.

Validation results are applied before `onSubmit` runs, so resetting form state
inside `onSubmit` (e.g. after a successful submit) is not overwritten. Submitting again while a submit is in progress is ignored.

`onSubmit` may be async. The form's `isSubmitting` aggregate state (see
[Aggregate Form State](#aggregate-form-state)) is `true` from the moment the
form is submitted until validation and the returned promise settle, even if it
rejects.

### Validating without submitting

`useForm()` returns a `validate` function for the surrounding `<Form>`. It
validates every mounted field exactly like a submit does: it shows errors and
focuses the first invalid field (unless `focusFirstError` is `false`). It
resolves with whether all fields are valid. It does not call `onSubmit`.

Because only mounted fields are validated, this works well for multi-step
forms, where each step validates just its own fields:

```tsx
import { Form, useForm } from "@fransek/form";

function Wizard() {
  const [step, setStep] = useState(0);

  return (
    <Form onSubmit={() => save(/* ... */)}>
      {step === 0 && <NameFields />}
      {step === 1 && <ContactFields />}
      <WizardButtons step={step} onNext={() => setStep(step + 1)} />
    </Form>
  );
}

function WizardButtons({ step, onNext }: { step: number; onNext: () => void }) {
  const { validate } = useForm();

  if (step === 1) {
    return <button type="submit">Finish</button>;
  }

  return (
    <button
      type="button"
      onClick={async () => {
        if (await validate()) onNext();
      }}
    >
      Next
    </button>
  );
}
```

`validate` resolves with `false` without validating while a submit is in
progress, and with `true` when called outside a `<Form>`. It doesn't change
`isSubmitting`.

## Aggregate Form State

`<FormState>` reactively derives the combined state of every field in the
surrounding `<Form>` and passes it to a render prop. It re-renders only when the
aggregate changes — typing that doesn't flip a flag does not cause extra renders.

```tsx
import { Field, Form, FormState } from "@fransek/form";

<Form
  onSubmit={async () => {
    await save(); // isSubmitting is true while this runs
  }}
>
  <Field state={name} onChange={setName} validation={{ onChange: required }}>
    {(props) => <input {/* ... */} />}
  </Field>

  <FormState>
    {({ canSubmit, isSubmitting }) => (
      <button type="submit" disabled={!canSubmit}>
        {isSubmitting ? "Submitting…" : "Submit"}
      </button>
    )}
  </FormState>
</Form>;
```

The render prop receives a `FormAggregateState`:

```ts
interface FormAggregateState {
  isValid: boolean; // every field is valid (true when there are no fields)
  isTouched: boolean; // at least one field has been touched
  isDirty: boolean; // at least one field value has changed
  isValidating: boolean; // at least one field is running async validation
  isSubmitting: boolean; // submit validation or an async onSubmit is in flight
  canSubmit: boolean; // isValid && !isSubmitting && !isValidating
}
```

`canSubmit` intentionally does **not** require the form to be dirty, so a
pristine but valid form (e.g. one with only optional fields) is submittable.
Compose `canSubmit && isDirty` yourself if you want to block submitting an
unchanged form.

## Render Props

The `children` function of `<Field>` receives a `FieldRenderProps<T>` object:

```ts
interface FieldRenderProps<T> extends FieldState<T> {
  handleChange: (value: T) => void; // call on input change
  handleBlur: () => void; // call on input blur
  focusRef: (el: HTMLElement | null) => void; // attach to the element to focus on errors
}
```

Attach `focusRef` to the element that should receive focus (for a group of radios or checkboxes, the first one) so the field can be focused when it has an error.

## Hooks

`<Field>` and `<FormState>` have hook equivalents. They behave identically, so
pick whichever reads better. The hooks are handy for building reusable input
components without nesting render props.

```tsx
import { FieldState, useField, useFormState } from "@fransek/form";

function TextInput({
  label,
  state,
  onChange,
}: {
  label: string;
  state: FieldState<string>;
  onChange: (state: FieldState<string>) => void;
}) {
  const { value, errorMessage, handleChange, handleBlur, focusRef } = useField({
    state,
    onChange,
    validation: { onChange: required },
  });

  return (
    <label>
      {label}
      <input
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        onBlur={handleBlur}
        ref={focusRef}
      />
      {errorMessage && <p>{errorMessage}</p>}
    </label>
  );
}

function SubmitButton() {
  const { canSubmit, isSubmitting } = useFormState();
  return (
    <button type="submit" disabled={!canSubmit}>
      {isSubmitting ? "Submitting…" : "Submit"}
    </button>
  );
}
```

`useField` takes the same options as `<Field>` except `children`, and returns
the same `FieldRenderProps<T>` the render prop receives. Destructure the result
as above. `eslint-plugin-react-hooks` treats an object holding `focusRef` as a
ref, and reports reads such as `field.value` during render.

`useFormState` must be called inside a `<Form>`. It re-renders the component
only when the aggregate state changes.

## Performance

Field state lives in your component, so by default every change re-renders the
component that holds it. That's usually the whole form. For most forms this
doesn't matter. For large forms, split each field into a memoized component
and give it a stable setter. A change then re-renders only the field that
changed:

```tsx
import { FieldState, useField } from "@fransek/form";
import { memo, useCallback, useState } from "react";

const TextField = memo(function TextField({
  state,
  onChange,
}: {
  state: FieldState<string>;
  onChange: (state: FieldState<string>) => void;
}) {
  const { value, errorMessage, handleChange, handleBlur, focusRef } = useField({
    state,
    onChange,
    validation: { onChange: required },
  });
  return (
    <>
      <input
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        onBlur={handleBlur}
        ref={focusRef}
      />
      {errorMessage && <p>{errorMessage}</p>}
    </>
  );
});

function BigForm() {
  const [form, setForm] = useState({
    name: createFieldState(""),
    email: createFieldState(""),
  });

  const setName = useCallback(
    (name: FieldState<string>) => setForm((prev) => ({ ...prev, name })),
    [],
  );
  const setEmail = useCallback(
    (email: FieldState<string>) => setForm((prev) => ({ ...prev, email })),
    [],
  );

  return (
    <Form onSubmit={/* ... */}>
      <TextField state={form.name} onChange={setName} />
      <TextField state={form.email} onChange={setEmail} />
    </Form>
  );
}
```

`handleChange`, `handleBlur` and `focusRef` keep the same identity across
renders, even when `onChange` or `validation` are passed inline. You can pass
them on to memoized input components too.

### React Compiler

With the [React Compiler](https://react.dev/learn/react-compiler), you don't
need the manual `memo` and `useCallback` from the example above. The compiler
memoizes components and callbacks for you, including inline setters like
`(email) => setForm((prev) => ({ ...prev, email }))`. Because the field
handlers keep a stable identity, compiled components that receive them can
still skip re-rendering.

The compiler's lint rules (`eslint-plugin-react-hooks`) treat the object
returned by `useField` as a ref, because it holds `focusRef`. Destructure the
result, as in the examples, rather than reading `field.value` during render.

## Zod

Create validators from [Zod](https://zod.dev) schemas (v3, v4 or `zod/mini`) with the helpers exported from `@fransek/form/zod`. Each returns the message of the first issue, or `undefined` if the value passes.

```tsx
import { zodValidator, zodValidatorAsync } from "@fransek/form/zod";
import { z } from "zod";

const email = z.string().min(1, "Email is required").email("Invalid email");

const isAvailable = z
  .string()
  .refine(async (value) => !(await isTaken(value)), "Email is already taken");

<Field
  state={state}
  onChange={setState}
  validation={{
    onChange: zodValidator(email),
    onBlurAsync: zodValidatorAsync(isAvailable),
  }}
>
  {/* ... */}
</Field>;
```

Use `zodValidatorAsync` for schemas with async refinements or transforms, since Zod throws when parsing those synchronously. To reuse an object schema, pass its field schemas, e.g. `zodValidator(schema.shape.email)`.

### Object schemas and cross-field rules

`useZodValidation(schema, form)` validates a whole form against one object
schema. Each key of the schema maps to a field state, and the hook returns the
`validation` to pass to each field:

```tsx
import { useZodValidation } from "@fransek/form/zod";

const schema = z
  .object({
    username: z.string().min(3, "Too short"),
    password: z.string().min(8, "Too short"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    message: "Passwords do not match",
    path: ["confirm"], // the field that shows the error
  });

function SignUpForm() {
  const [form, setForm] = useState({
    username: createFieldState(""),
    password: createFieldState(""),
    confirm: createFieldState(""),
  });
  const validation = useZodValidation(schema, form);

  return (
    <Form onSubmit={/* ... */}>
      <Field
        state={form.confirm}
        onChange={(confirm) => setForm((prev) => ({ ...prev, confirm }))}
        validation={validation.confirm}
      >
        {/* ... */}
      </Field>
      {/* ... */}
    </Form>
  );
}
```

- Dependencies between fields are inferred. Changing `password` revalidates
  `confirm` only if it changes the result for `confirm`, so unrelated changes
  don't clear a field's async or server error.
- Each entry is a regular `validation` object with an `onChange` validator.
  Extend it to add async checks:
  `validation={{ ...validation.username, onChangeAsync: checkAvailable }}`.
- The schema must be synchronous; Zod throws for async refinements and
  transforms.
- A field shows the first issue at or below its key. Issues without a mounted
  field, such as those of a `.refine` without a `path`, are not shown and don't
  prevent the form from submitting.
- Define the schema outside the component, or memoize it, to avoid parsing the
  form on every render.

#### When cross-field rules run

Zod skips object-level refinements (`.refine`/`.superRefine`) while any value
has the wrong type, such as `null` for an unselected enum. Failed checks like
`.min()` or `.email()` don't prevent them from running. In Zod 4, use the
[`when`](https://zod.dev/api) option to decide yourself when a refinement
runs.

#### Nested fields

For a field at a nested path, such as a row in a list, use the lower-level
`zodSchemaValidator(schema, values, path)`. It parses
`values` with the field's current value placed at `path`, and returns the first
issue at that path. Issues of other fields are ignored.

```tsx
import { zodSchemaValidator } from "@fransek/form/zod";

const schema = z
  .object({
    password: z.string().min(8, "At least 8 characters"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    message: "Passwords do not match",
    path: ["confirm"],
  });

// Build the values from the field states you own.
const values = { password: form.password.value, confirm: form.confirm.value };

<Field
  state={form.confirm}
  onChange={setConfirm}
  validation={{
    onChange: {
      validator: zodSchemaValidator(schema, values, "confirm"),
      dependencies: [values.password], // revalidate when the password changes
    },
  }}
>
  {/* ... */}
</Field>;
```

- `path` is a key (`"confirm"`) or a path into nested objects and arrays
  (`["items", index, "name"]`).
- Pass the values the field's rules depend on as `dependencies`, so the field
  revalidates when they change.
- Object-level refinements are subject to the
  [caveat below](#when-cross-field-rules-run).
- Use `zodSchemaValidatorAsync` for schemas with async refinements or
  transforms.

## Validate a FieldState Manually

For cross-field validation inside a form, prefer validator `dependencies` on
the relevant `<Field>`. That keeps revalidation attached to the field that owns the
error state:

```tsx
<Field
  state={repeatPassword}
  onChange={setRepeatPassword}
  validation={{
    onChange: {
      validator: (value) =>
        value !== password.value ? "Passwords do not match" : undefined,
      dependencies: [password.value],
    },
  }}
>
```

Use `validate` or `validateAsync` when you need to validate a `FieldState`
manually outside a `<Field>` lifecycle — for example, in custom state
orchestration, reducers, or tests:

```tsx
const nextCoupon = validate(form.coupon, [requiredCoupon, knownCoupon]);
const nextEmail = await validateAsync(form.email, [
  requiredEmail,
  checkEmailAvailability,
]);

setForm((prev) => ({
  ...prev,
  coupon: nextCoupon,
  email: nextEmail,
}));
```

`validate` accepts a single validator or an array and stops at the first error.
`validateAsync` runs all validators in parallel and returns the first error in
validator-list order.

## Dynamic Fields

Manage dynamic field lists by storing each field's `FieldState` in an array:

```tsx
const [items, setItems] = useState<{ id: number; state: FieldState<string> }[]>(
  [],
);

// Add a field
setItems((prev) => [...prev, { id: nextId++, state: createFieldState("") }]);

// Render
{
  items.map((item) => (
    <Field
      key={item.id}
      state={item.state}
      onChange={(state) =>
        setItems((prev) =>
          prev.map((i) => (i.id === item.id ? { ...i, state } : i)),
        )
      }
      validation={{ onChange: required }}
    >
      {(props) => (
        <input
          value={props.value}
          onChange={(e) => props.handleChange(e.target.value)}
          onBlur={props.handleBlur}
          ref={props.focusRef}
        />
      )}
    </Field>
  ));
}
```

Update items by id rather than by index, so an update from a field whose row
has moved (or an async validation that settles after a row was removed) is
applied to the right item.

Fields only take part in submit-time validation while they are mounted. Fields
that are hidden or unmounted (e.g. inactive steps of a wizard or collapsed
sections) are intentionally not validated.

## Resetting & Initial Values

Because you own the field state, resetting a field is just replacing its state:

```tsx
const initial = { name: "", email: "" };

const [name, setName] = useState(createFieldState(initial.name));
const [email, setEmail] = useState(createFieldState(initial.email));

function reset() {
  setName(createFieldState(initial.name));
  setEmail(createFieldState(initial.email));
}

<Form
  onSubmit={async () => {
    await save({ name: name.value, email: email.value });
    reset(); // validation results are applied before onSubmit, so this sticks
  }}
>
  {/* ... */}
</Form>;
```

`isDirty` means the field has been changed by the user at some point. It does
not track whether the value differs from its initial value. If you need that,
compare against the initial value yourself:

```ts
const hasChanges = name.value !== initial.name || email.value !== initial.email;
```
