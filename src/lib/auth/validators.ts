import { z } from "zod";

// A short list of the most common passwords; anything on it is rejected.
const COMMON = new Set([
  "password", "password1", "password123", "12345678", "123456789", "1234567890", "qwerty123",
  "qwertyuiop", "iloveyou", "11111111", "00000000", "abc12345", "admin123", "welcome1",
  "letmein1", "india123", "computer", "baseball", "football", "sunshine", "princess",
  "1q2w3e4r", "passw0rd", "zaq12wsx", "qwerty12", "asdfghjk", "87654321", "pcdailydeals",
]);

export const emailSchema = z
  .email("Enter a valid e-mail address.")
  .max(254)
  .transform((v) => v.trim().toLowerCase());

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(128, "Use at most 128 characters.")
  .refine((v) => !COMMON.has(v.toLowerCase()), "This password is too common. Choose another one.");

export const nameSchema = z.string().trim().min(1, "Enter your name.").max(80);

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password.").max(128),
});

export const registerSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
  })
  .refine((d) => d.password.toLowerCase() !== d.email, {
    path: ["password"],
    message: "Your password can't be your e-mail address.",
  });

export type FieldErrors = Partial<Record<string, string[]>>;

/** Shape returned by every auth form action. */
export type FormState = {
  ok?: boolean;
  message?: string;
  errors?: FieldErrors;
  values?: Record<string, string>;
};
