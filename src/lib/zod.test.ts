import { describe, expect, it } from "vitest";
import { z } from "zod";
import * as zm from "zod/mini";
import { zodValidator, zodValidatorAsync } from "../zod";

describe("zodValidator", () => {
  const validator = zodValidator(
    z.string().min(1, "Required").email("Invalid email"),
  );

  it("returns undefined for valid values", () => {
    expect(validator("a@b.com")).toBeUndefined();
  });

  it("returns the first issue message", () => {
    expect(validator("")).toBe("Required");
    expect(validator("nope")).toBe("Invalid email");
  });

  it("works with field schemas from an object schema", () => {
    const schema = z.object({ age: z.number().min(18, "Too young") });
    const age = zodValidator(schema.shape.age);
    expect(age(17)).toBe("Too young");
    expect(age(18)).toBeUndefined();
  });

  it("works with zod/mini schemas", () => {
    const mini = zodValidator(zm.string().check(zm.minLength(3, "Too short")));
    expect(mini("ab")).toBe("Too short");
    expect(mini("abc")).toBeUndefined();
  });
});

describe("zodValidatorAsync", () => {
  const validator = zodValidatorAsync(
    z.string().refine(async (v) => v !== "taken", "Already taken"),
  );

  it("resolves undefined for valid values", async () => {
    await expect(validator("free")).resolves.toBeUndefined();
  });

  it("resolves the first issue message from async refinements", async () => {
    await expect(validator("taken")).resolves.toBe("Already taken");
  });
});
