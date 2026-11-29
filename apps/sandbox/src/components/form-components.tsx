import { FieldRenderProps } from "@fransek/form";
import { Checkbox, CheckboxProps } from "@fransek/ui/checkbox";
import { CheckboxGroup, CheckboxGroupProps } from "@fransek/ui/checkbox-group";
import { DatePicker, DatePickerProps } from "@fransek/ui/date-picker";
import { Input, InputProps } from "@fransek/ui/input";
import { RadioGroup, RadioGroupProps } from "@fransek/ui/radio-group";
import { Select, SelectProps } from "@fransek/ui/select";
import { Textarea, TextareaProps } from "@fransek/ui/textarea";

interface FieldProps<T> {
  field: FieldRenderProps<T>;
}
export function FormInput({
  field: {
    handleChange,
    handleBlur,
    value,
    focusRef,
    isValidating,
    errorMessage,
  },
  ...rest
}: InputProps & FieldProps<string>) {
  return (
    <Input
      onValueChange={handleChange}
      onBlur={handleBlur}
      value={value}
      ref={focusRef}
      isValidating={isValidating}
      errorMessage={errorMessage}
      {...rest}
    />
  );
}
export function FormTextarea({
  field: {
    handleChange,
    handleBlur,
    value,
    focusRef,
    isValidating,
    errorMessage,
  },
  ...rest
}: TextareaProps & FieldProps<string>) {
  return (
    <Textarea
      onValueChange={handleChange}
      onBlur={handleBlur}
      value={value}
      ref={focusRef}
      isValidating={isValidating}
      errorMessage={errorMessage}
      {...rest}
    />
  );
}
export function FormRadioGroup({
  field: { handleChange, handleBlur, value, isValidating, errorMessage },
  ...rest
}: RadioGroupProps<string | null> & FieldProps<string | null>) {
  return (
    <RadioGroup
      errorMessage={errorMessage}
      onValueChange={handleChange}
      onBlur={handleBlur}
      value={value}
      isValidating={isValidating}
      {...rest}
    />
  );
}
export function FormCheckboxGroup({
  field: { handleChange, handleBlur, value, isValidating, errorMessage },
  ...rest
}: CheckboxGroupProps & FieldProps<string[]>) {
  return (
    <CheckboxGroup
      errorMessage={errorMessage}
      onValueChange={handleChange}
      onBlur={handleBlur}
      value={value}
      isValidating={isValidating}
      {...rest}
    />
  );
}
export function FormCheckbox({
  field: {
    handleChange,
    handleBlur,
    value,
    isValidating,
    errorMessage,
    focusRef,
  },
  ...rest
}: CheckboxProps & FieldProps<boolean>) {
  return (
    <Checkbox
      errorMessage={errorMessage}
      onCheckedChange={handleChange}
      onBlur={handleBlur}
      checked={value}
      ref={focusRef}
      isValidating={isValidating}
      {...rest}
    />
  );
}
export function FormSelect({
  field: {
    handleChange,
    handleBlur,
    value,
    isValidating,
    errorMessage,
    focusRef,
  },
  ...rest
}: SelectProps<string | null> & FieldProps<string | null>) {
  return (
    <Select
      errorMessage={errorMessage}
      onValueChange={handleChange}
      onBlur={handleBlur}
      value={value}
      ref={focusRef}
      isValidating={isValidating}
      {...rest}
    />
  );
}
export function FormDatePicker({
  field: {
    handleChange,
    handleBlur,
    value,
    isValidating,
    errorMessage,
    focusRef,
  },
  ...rest
}: DatePickerProps & FieldProps<string>) {
  return (
    <DatePicker
      errorMessage={errorMessage}
      onValueChange={handleChange}
      onBlur={handleBlur}
      value={value}
      ref={focusRef}
      isValidating={isValidating}
      {...rest}
    />
  );
}
