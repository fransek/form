"use client";
import { FormData } from "./utils";

export const submitForm = async (formData: FormData) => {
  await new Promise((resolve) => setTimeout(resolve, 200));
  if (formData.summary.value.toLowerCase() === "error") {
    return {
      ok: false,
      errors: { summary: "Summary cannot be 'error'." },
    };
  }
  return { ok: true, errors: {} };
};
