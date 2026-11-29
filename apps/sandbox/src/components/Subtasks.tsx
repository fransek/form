import { ServerErrors } from "@/lib/server-simulator";
import { initialFormData } from "@/lib/utils";
import { validateSubtask } from "@/lib/validation";
import { createFieldState, Field } from "@fransek/form";
import { Button } from "@fransek/ui/button";
import { Fieldset } from "@fransek/ui/fieldset";
import { Plus, Trash } from "lucide-react";
import { useRef } from "react";
import { FormInput } from "./form-components";

interface SubtasksProps {
  formData: typeof initialFormData;
  setFormData: React.Dispatch<React.SetStateAction<typeof initialFormData>>;
  serverErrors: ServerErrors;
}

export function Subtasks({
  formData,
  setFormData,
  serverErrors,
}: SubtasksProps) {
  const nextSubtaskId = useRef(0);
  return (
    <Fieldset legend="Subtasks">
      {formData.subtasks.map((subtask, index) => (
        <Field
          key={subtask.id}
          state={subtask.state}
          onChange={(value) =>
            setFormData((prev) => {
              const subtasks = [...prev.subtasks];
              subtasks[index].state = value;
              return { ...prev, subtasks };
            })
          }
          validation={{ onChange: validateSubtask }}
          submitError={serverErrors.subtasks?.[subtask.id]}
        >
          {(field) => (
            <FormInput
              label={`Subtask ${index + 1}`}
              className="bg-background"
              field={field}
              rightAdornment={
                <Button
                  variant="danger-subtle"
                  size="icon"
                  onClick={() =>
                    setFormData((prev) => {
                      const newSubtasks = prev.subtasks.filter(
                        (_, i) => i !== index,
                      );
                      return { ...prev, subtasks: newSubtasks };
                    })
                  }
                >
                  <Trash className="size-4" />
                </Button>
              }
            />
          )}
        </Field>
      ))}
      <Button
        variant="ghost"
        className="w-fit"
        onClick={() => {
          const id = nextSubtaskId.current++;
          setFormData((prev) => ({
            ...prev,
            subtasks: [...prev.subtasks, { state: createFieldState(""), id }],
          }));
        }}
      >
        <Plus className="size-5" />
        Add subtask
      </Button>
    </Fieldset>
  );
}
