import { FieldState, createFieldState } from "@fransek/form";

export type FormData = {
  summary: FieldState<string>;
  description: FieldState<string>;
  type: FieldState<string | null>;
  priority: FieldState<string | null>;
  startDate: FieldState<string>;
  dueDate: FieldState<string>;
  assignees: FieldState<string[]>;
  subtasks: { state: FieldState<string>; id: number }[];
  acceptTerms: FieldState<boolean>;
};

export const initialFormData: FormData = {
  summary: createFieldState(""),
  description: createFieldState(""),
  type: createFieldState(null),
  priority: createFieldState(null),
  startDate: createFieldState(""),
  dueDate: createFieldState(""),
  assignees: createFieldState([]),
  subtasks: [],
  acceptTerms: createFieldState(false),
};
