import { z } from "zod";

export const createUserSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(100),
  email: z.string().trim().email("Enter a valid email address.").toLowerCase(),
  role: z.enum(["STUDENT", "INSTRUCTOR"]),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters.")
    .max(128)
    .regex(/[A-Z]/, "Password needs an uppercase letter.")
    .regex(/[a-z]/, "Password needs a lowercase letter.")
    .regex(/[0-9]/, "Password needs a number.")
    .optional(),
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  role: z.enum(["STUDENT", "INSTRUCTOR"]).optional(),
  isActive: z.boolean().optional(),
});

export const csvUserRowSchema = z.object({
  name: z.string().trim().min(2, "Name is too short (min 2 chars).").max(100),
  email: z.string().trim().email("Invalid email format.").toLowerCase(),
  role: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.enum(["STUDENT", "INSTRUCTOR"], { message: "Role must be STUDENT or INSTRUCTOR." })),
});

export const createCourseSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Course code must be at least 2 characters.")
    .max(24)
    .toUpperCase()
    .regex(/^[A-Z0-9-]+$/, "Use only letters, numbers, and hyphens."),
  title: z.string().trim().min(3, "Title must be at least 3 characters.").max(120),
  description: z.string().trim().min(10, "Description must be at least 10 characters.").max(1000),
});

export const updateCourseSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(24)
    .toUpperCase()
    .regex(/^[A-Z0-9-]+$/)
    .optional(),
  title: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().min(10).max(1000).optional(),
  isActive: z.boolean().optional(),
});

export const assignInstructorSchema = z.object({
  instructorId: z.string().trim().min(1, "Instructor ID is required."),
});

export const enrollStudentSchema = z.object({
  studentId: z.string().trim().min(1, "Student ID is required."),
});

export const createTopicSchema = z.object({
  name: z.string().trim().min(2, "Topic name must be at least 2 characters.").max(100),
  description: z.string().trim().max(400).optional().nullable(),
});
