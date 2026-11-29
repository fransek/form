"use client";

import { priorities } from "@/lib/options";
import { initialFormData } from "@/lib/utils";
import {
  dateFormat,
  validateAcceptTerms,
  validateAssignee,
  validateDueDate,
  validatePriority,
  validateStartDate,
  validateSummary,
  validateSummaryAsync,
  validateType,
} from "@/lib/validation";
import { Field, Form, FormState, setErrorMessage } from "@fransek/form";
import { Button } from "@fransek/ui/button";
import { Checkbox } from "@fransek/ui/checkbox";
import { Dialog } from "@fransek/ui/dialog";
import { Radio } from "@fransek/ui/radio";
import { cn } from "@fransek/ui/utils";
import { useState } from "react";
import { submitForm } from "../lib/server-simulator";
import { Subtasks } from "./Subtasks";
import {
  FormCheckbox,
  FormCheckboxGroup,
  FormDatePicker,
  FormInput,
  FormRadioGroup,
  FormSelect,
  FormTextarea,
} from "./form-components";

export function FormExample() {
  const [formData, setFormData] = useState(initialFormData);
  const [dialogOpen, setDialogOpen] = useState(false);

  async function submit() {
    const { errors, ok } = await submitForm(formData);
    if (ok) {
      setDialogOpen(true);
      return;
    }
    setFormData((prev) => ({
      ...prev,
      summary: setErrorMessage(prev.summary, errors.summary),
      description: setErrorMessage(prev.description, errors.description),
      type: setErrorMessage(prev.type, errors.type),
      priority: setErrorMessage(prev.priority, errors.priority),
      startDate: setErrorMessage(prev.startDate, errors.startDate),
      dueDate: setErrorMessage(prev.dueDate, errors.dueDate),
      assignees: setErrorMessage(prev.assignees, errors.assignees),
      subtasks: prev.subtasks.map(({ state, id }) => ({
        state: setErrorMessage(state, errors.subtasks?.[id]),
        id,
      })),
      acceptTerms: setErrorMessage(prev.acceptTerms, errors.acceptTerms),
    }));
  }

  return (
    <Form
      className="mx-2 flex flex-col gap-4 rounded-lg border p-6"
      onSubmit={submit}
      onReset={() => setFormData(initialFormData)}
    >
      <h1 className="heading-lg">New Task</h1>

      <Field
        state={formData.summary}
        onChange={(summary) => setFormData((prev) => ({ ...prev, summary }))}
        validation={{
          onChange: validateSummary,
          onChangeAsync: validateSummaryAsync,
        }}
      >
        {(field) => (
          <FormInput
            label="Summary"
            isValidatingMessage="Checking availability..."
            field={field}
          />
        )}
      </Field>

      <Field
        state={formData.description}
        onChange={(description) =>
          setFormData((prev) => ({ ...prev, description }))
        }
      >
        {(field) => <FormTextarea label="Description" rows={4} field={field} />}
      </Field>

      <Field
        state={formData.type}
        onChange={(type) => setFormData((prev) => ({ ...prev, type }))}
        validation={{ onChange: validateType }}
      >
        {(field) => (
          <FormRadioGroup label="Type" field={field}>
            <Radio value="bug" label="Bug" ref={field.focusRef} />
            <Radio value="feature" label="Feature" />
            <Radio value="improvement" label="Improvement" />
          </FormRadioGroup>
        )}
      </Field>

      <Field
        state={formData.priority}
        onChange={(priority) => setFormData((prev) => ({ ...prev, priority }))}
        validation={{ onChange: validatePriority }}
      >
        {(field) => (
          <FormSelect
            label="Priority"
            placeholder="Select priority"
            items={priorities.map(({ value, label, className }) => ({
              value,
              label: (
                <span className={cn("flex items-center gap-2")}>
                  <span
                    className={cn("ml-1 size-1.5 rounded-full", className)}
                  />
                  {label}
                </span>
              ),
            }))}
            field={field}
          />
        )}
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          state={formData.startDate}
          onChange={(startDate) =>
            setFormData((prev) => ({ ...prev, startDate }))
          }
          validation={{ onChange: validateStartDate(formData.dueDate.value) }}
        >
          {(field) => (
            <FormDatePicker
              label="Start Date"
              format={dateFormat}
              calendarProps={{
                autoFocus: false,
              }}
              field={field}
            />
          )}
        </Field>

        <Field
          state={formData.dueDate}
          onChange={(dueDate) => setFormData((prev) => ({ ...prev, dueDate }))}
          validation={{ onChange: validateDueDate(formData.startDate.value) }}
        >
          {(field) => (
            <FormDatePicker
              label="Due Date"
              format={dateFormat}
              calendarProps={{
                autoFocus: false,
              }}
              field={field}
            />
          )}
        </Field>
      </div>

      <Field
        state={formData.assignees}
        onChange={(assignees) =>
          setFormData((prev) => ({ ...prev, assignees }))
        }
        validation={{ onChange: validateAssignee }}
        validationMode="dirty"
      >
        {(field) => (
          <FormCheckboxGroup label="Assignees" field={field}>
            <Checkbox value="alice" label="Alice" ref={field.focusRef} />
            <Checkbox value="bob" label="Bob" />
            <Checkbox value="charlie" label="Charlie" />
          </FormCheckboxGroup>
        )}
      </Field>

      <Subtasks formData={formData} setFormData={setFormData} />

      <Field
        state={formData.acceptTerms}
        onChange={(acceptTerms) =>
          setFormData((prev) => ({ ...prev, acceptTerms }))
        }
        validation={{ onChange: validateAcceptTerms }}
      >
        {(field) => <FormCheckbox label="Accept Terms" field={field} />}
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Button variant="secondary" type="reset">
          Reset
        </Button>
        <FormState>
          {({ isSubmitting }) => (
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Creating..." : "Create Task"}
            </Button>
          )}
        </FormState>
      </div>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) {
            setFormData(initialFormData);
            window.scrollTo(0, 0);
          }
        }}
        popupProps={{ className: "z-10" }}
      >
        <Dialog.Title className="mb-4">Task created!</Dialog.Title>
        <Dialog.Close render={<Button />}>OK</Dialog.Close>
      </Dialog>
    </Form>
  );
}
