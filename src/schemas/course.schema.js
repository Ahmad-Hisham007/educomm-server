import { z } from "zod";

export const levelEnum = z.enum(["beginner", "intermediate", "advanced"]);
export const currencyEnum = z.enum(["BDT"]);
export const languageEnum = z.enum(["English", "Bangla"]);
export const courseStatusEnum = z.enum(["draft", "pending", "published", "rejected"]);

export const objectIdString = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid id");

export const slugOrIdParam = z.object({
  slugOrId: z.string().trim().min(1).max(200),
});

export const courseIdParam = z.object({
  id: objectIdString,
});

const requiredCreateFields = {
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(120),
  description: z
    .string()
    .trim()
    .min(10, "Description must be at least 10 characters")
    .max(5000),
  thumbnail: z.string().trim().url("Invalid thumbnail URL"),
  category: z.string().trim().min(2, "Category is required").max(50),
  level: levelEnum,
  price: z.number().min(0, "Price cannot be negative"),
  totalSeats: z.number().int().positive("totalSeats must be a positive integer"),
  durationHours: z.number().positive("durationHours must be positive").optional(),
  durationDays: z.number().positive("durationDays must be positive").optional(),
};

const createCourseObject = z.object({
  ...requiredCreateFields,
  language: languageEnum.default("Bangla"),
  totalLessons: z.number().int().min(0).default(0),
});

export const createCourseBody = createCourseObject.refine(
  (data) => data.durationHours || data.durationDays,
  {
    message: "Provide durationHours or durationDays",
    path: ["durationHours"],
  },
);

// Every field optional for updates and NO defaults, so omitted fields
// are never overwritten. Unknown keys are stripped by Zod.
export const updateCourseBody = z
  .object({
    ...requiredCreateFields,
    language: languageEnum,
    totalLessons: z.number().int().min(0),
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

export const listCoursesQuery = z
  .object({
    search: z.string().trim().optional(),
    category: z.string().trim().optional(),
    level: levelEnum.optional(),
    language: languageEnum.optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    sort: z.enum(["newest", "price-low", "price-high", "popular"]).default("newest"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(12),
  })
  .refine(
    (data) =>
      data.minPrice === undefined ||
      data.maxPrice === undefined ||
      data.minPrice <= data.maxPrice,
    { message: "minPrice cannot be greater than maxPrice", path: ["minPrice"] },
  );
