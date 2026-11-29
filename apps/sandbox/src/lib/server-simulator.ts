"use client";
import { parse } from "date-fns";
import { FormData } from "./utils";
import { dateFormat } from "./validation";

const yearOf = (value: string) =>
  parse(value, dateFormat, new Date()).getFullYear();

export type ServerErrors = Partial<
  Record<Exclude<keyof FormData, "subtasks">, string>
> & {
  /** Keyed by subtask id, not array index, so errors stay with their row. */
  subtasks?: Record<number, string>;
};

export type ServerResponse = {
  ok: boolean;
  errors: ServerErrors;
};

export const submitForm = async (
  formData: FormData,
): Promise<ServerResponse> => {
  await new Promise((resolve) => setTimeout(resolve, 200));
  const errors: ServerErrors = {};
  if (/[<>{}[\]\\|`~^]/.test(formData.summary.value)) {
    errors.summary =
      "Summary cannot contain special characters like < > { } [ ] \\ | ` ~ ^.";
  }
  if (formData.description.value.length > 500) {
    errors.description = "Description cannot be longer than 500 characters.";
  }
  if (yearOf(formData.startDate.value) > 2999) {
    errors.startDate = "Start date cannot be after the year 2999.";
  }
  if (yearOf(formData.dueDate.value) > 2999) {
    errors.dueDate = "Due date cannot be after the year 2999.";
  }
  if (formData.assignees.value.includes("charlie")) {
    errors.assignees = "Charlie cannot be assigned to this task.";
  }
  return {
    ok: Object.keys(errors).length === 0,
    errors,
  };
};
