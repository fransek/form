"use client";

import { priorities } from "@/lib/options";
import { cn, initialFormData } from "@/lib/utils";
import {
  dateFormat,
  validateAssignee,
  validateDueDate,
  validatePriority,
  validateStartDate,
  validateSummary,
  validateSummaryAsync,
  validateType,
} from "@/lib/validation";
import { Field, Form, FormState } from "@fransek/form";
import {
  Checkbox,
  CheckboxGroup,
  DatePicker,
  Dialog,
  DialogClose,
  DialogTitle,
  Radio,
  RadioGroup,
} from "@fransek/ui";
import { Button } from "@fransek/ui/button";
import { Input } from "@fransek/ui/input";
import { Select } from "@fransek/ui/select";
import { Textarea } from "@fransek/ui/textarea";
import { useState } from "react";
import { submitForm } from "../lib/server-simulator";
import { Subtasks } from "./Subtasks";

type ServerErrors = Awaited<ReturnType<typeof submitForm>>["errors"];

export function FormExample() {
  const [formData, setFormData] = useState(initialFormData);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [serverErrors, setServerErrors] = useState<ServerErrors>({});

  return (
    <Form
      className="mx-2 flex flex-col gap-4 rounded-lg border p-6"
      onSubmit={async () => {
        const response = await submitForm(formData);
        setServerErrors(response.errors);
        if (response.ok) {
          setDialogOpen(true);
        }
      }}
      onReset={() => {
        setFormData(initialFormData);
        setServerErrors({});
      }}
    >
      <h1 className="heading-lg">New Task</h1>

      <Field
        state={formData.summary}
        onChange={(summary) => setFormData((prev) => ({ ...prev, summary }))}
        submitError={serverErrors.summary}
        validation={{
          onChange: validateSummary,
          onChangeAsync: validateSummaryAsync,
        }}
      >
        {(props) => (
          <Input
            label="Summary"
            errorMessage={props.errorMessage}
            onValueChange={props.handleChange}
            onBlur={props.handleBlur}
            value={props.value}
            ref={props.focusRef}
            isValidating={props.isValidating}
            isValidatingMessage="Checking availability..."
          />
        )}
      </Field>

      <Field
        state={formData.description}
        onChange={(description) =>
          setFormData((prev) => ({ ...prev, description }))
        }
      >
        {(props) => (
          <Textarea
            label="Description"
            rows={4}
            errorMessage={props.errorMessage}
            onValueChange={props.handleChange}
            onBlur={props.handleBlur}
            value={props.value}
            ref={props.focusRef}
            isValidating={props.isValidating}
          />
        )}
      </Field>

      <Field
        state={formData.type}
        onChange={(type) => setFormData((prev) => ({ ...prev, type }))}
        validation={{ onChange: validateType }}
      >
        {(props) => (
          <RadioGroup
            label="Type"
            errorMessage={props.errorMessage}
            onValueChange={props.handleChange}
            onBlur={props.handleBlur}
            value={props.value}
            isValidating={props.isValidating}
          >
            <Radio value="bug" label="Bug" ref={props.focusRef} />
            <Radio value="feature" label="Feature" />
            <Radio value="improvement" label="Improvement" />
          </RadioGroup>
        )}
      </Field>

      <Field
        state={formData.priority}
        onChange={(priority) => setFormData((prev) => ({ ...prev, priority }))}
        validation={{ onChange: validatePriority }}
      >
        {(props) => (
          <Select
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
            errorMessage={props.errorMessage}
            onValueChange={props.handleChange}
            onBlur={props.handleBlur}
            value={props.value}
            ref={props.focusRef}
            isValidating={props.isValidating}
          />
        )}
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          state={formData.startDate}
          onChange={(startDate) =>
            setFormData((prev) => ({ ...prev, startDate }))
          }
          validation={{
            onChange: {
              validator: validateStartDate(formData.dueDate.value),
              dependencies: [formData.dueDate.value],
            },
          }}
        >
          {(props) => (
            <DatePicker
              label="Start Date"
              errorMessage={props.errorMessage}
              onValueChange={props.handleChange}
              onBlur={props.handleBlur}
              value={props.value}
              ref={props.focusRef}
              isValidating={props.isValidating}
              format={dateFormat}
              calendarProps={{
                autoFocus: false,
              }}
            />
          )}
        </Field>

        <Field
          state={formData.dueDate}
          onChange={(dueDate) => setFormData((prev) => ({ ...prev, dueDate }))}
          validation={{
            onChange: {
              validator: validateDueDate(formData.startDate.value),
              dependencies: [formData.startDate.value],
            },
          }}
        >
          {(props) => (
            <DatePicker
              label="Due Date"
              errorMessage={props.errorMessage}
              onValueChange={props.handleChange}
              onBlur={props.handleBlur}
              value={props.value}
              ref={props.focusRef}
              isValidating={props.isValidating}
              format={dateFormat}
              calendarProps={{
                autoFocus: false,
              }}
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
        {(props) => (
          <CheckboxGroup
            label="Assignees"
            errorMessage={props.errorMessage}
            onValueChange={props.handleChange}
            onBlur={props.handleBlur}
            value={props.value}
            isValidating={props.isValidating}
          >
            <Checkbox value="alice" label="Alice" ref={props.focusRef} />
            <Checkbox value="bob" label="Bob" />
            <Checkbox value="charlie" label="Charlie" />
          </CheckboxGroup>
        )}
      </Field>

      <Subtasks formData={formData} setFormData={setFormData} />

      <Field
        state={formData.createAnother}
        onChange={(createAnother) =>
          setFormData((prev) => ({ ...prev, createAnother }))
        }
      >
        {(props) => (
          <Checkbox
            label="Create another task"
            errorMessage={props.errorMessage}
            onCheckedChange={props.handleChange}
            onBlur={props.handleBlur}
            checked={props.value}
            ref={props.focusRef}
            isValidating={props.isValidating}
          />
        )}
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
        onOpenChange={setDialogOpen}
        popupProps={{ className: "z-10" }}
      >
        <DialogTitle className="mb-4">Task created!</DialogTitle>
        <DialogClose render={<Button />}>OK</DialogClose>
      </Dialog>
    </Form>
  );
}
