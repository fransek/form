import { describe, expect, it } from "vitest";
import { z } from "zod";
import * as zm from "zod/mini";
import {
  zodSchemaValidator,
  zodSchemaValidatorAsync,
  zodValidator,
  zodValidatorAsync,
} from "../zod";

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

describe("zodSchemaValidator", () => {
  const schema = z
    .object({
      password: z.string().min(3, "Too short"),
      confirm: z.string(),
    })
    .refine((v) => v.password === v.confirm, {
      message: "Passwords do not match",
      path: ["confirm"],
    });

  it("validates a field against cross-field refinements", () => {
    const confirm = zodSchemaValidator(
      schema,
      { password: "secret", confirm: "" },
      "confirm",
    );
    expect(confirm("other")).toBe("Passwords do not match");
    expect(confirm("secret")).toBeUndefined();
  });

  it("uses the validated value instead of the one in values", () => {
    const password = zodSchemaValidator(
      schema,
      { password: "", confirm: "abc" },
      "password",
    );
    expect(password("ab")).toBe("Too short");
    expect(password("abc")).toBeUndefined();
  });

  it("ignores issues of other fields", () => {
    const confirm = zodSchemaValidator(
      z.object({
        password: z.string().min(3, "Too short"),
        confirm: z.string(),
      }),
      { password: "", confirm: "" },
      "confirm",
    );
    expect(confirm("anything")).toBeUndefined();
  });

  it("supports paths into arrays and nested objects", () => {
    const items = z.object({
      items: z.array(z.object({ name: z.string().min(1, "Name required") })),
    });
    const values = { items: [{ name: "a" }, { name: "b" }] };
    const second = zodSchemaValidator(items, values, ["items", 1, "name"]);

    expect(second("")).toBe("Name required");
    expect(second("c")).toBeUndefined();
    // The original values are not mutated.
    expect(values.items[1].name).toBe("b");
  });

  it("works with field validators whose value type is inferred", () => {
    const validator: (value: string) => React.ReactNode = zodSchemaValidator(
      schema,
      { password: "secret", confirm: "" },
      "confirm",
    );
    expect(validator("nope")).toBe("Passwords do not match");
  });

  it("works with zod/mini schemas", () => {
    const mini = zm.object({
      name: zm.string().check(zm.minLength(3, "Too short")),
      other: zm.string(),
    });
    const name = zodSchemaValidator(mini, { name: "", other: "" }, "name");
    expect(name("ab")).toBe("Too short");
    expect(name("abc")).toBeUndefined();
  });
});

describe("zodSchemaValidatorAsync", () => {
  const schema = z
    .object({ username: z.string(), team: z.string() })
    .refine(async (v) => !(v.team === "a" && v.username === "taken"), {
      message: "Already taken in this team",
      path: ["username"],
    });

  it("resolves the issue message at the path from async refinements", async () => {
    const username = zodSchemaValidatorAsync(
      schema,
      { username: "", team: "a" },
      "username",
    );
    await expect(username("taken")).resolves.toBe("Already taken in this team");
    await expect(username("free")).resolves.toBeUndefined();
  });
});
