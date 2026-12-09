import { z } from "zod";

import { isAllowedPublicUrl } from "./realtime-url";

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalString = z.preprocess(emptyToUndefined, z.string().min(1).optional());

const isProduction = process.env.NODE_ENV === "production";
const isTestStack = process.env.NEXT_PUBLIC_TEST_STACK === "1";

const publicUrl = (name: string, fallback: string) =>
  z
    .string()
    .url()
    .default(fallback)
    .refine(
      (value) => isAllowedPublicUrl(value, { production: isProduction, testStack: isTestStack }),
      {
        message: `${name} must be a public https URL in production`,
      },
    );

const clientEnvSchema = z.object({
  NEXT_PUBLIC_SITE_URL: publicUrl("NEXT_PUBLIC_SITE_URL", "http://localhost:3000"),
  NEXT_PUBLIC_REALTIME_URL: publicUrl("NEXT_PUBLIC_REALTIME_URL", "http://localhost:5000"),
  NEXT_PUBLIC_DEFAULT_LOCALE: z.enum(["bn", "en"]).default("en"),
  NEXT_PUBLIC_SUPPORT_PHONE: optionalString,
  NEXT_PUBLIC_SUPPORT_EMAIL: optionalString,
  /** Cloud name; when set, Cloudinary images use the resizing loader. */
  NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: optionalString,
});

const parsed = clientEnvSchema.safeParse({
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_REALTIME_URL: process.env.NEXT_PUBLIC_REALTIME_URL,
  NEXT_PUBLIC_DEFAULT_LOCALE: process.env.NEXT_PUBLIC_DEFAULT_LOCALE,
  NEXT_PUBLIC_SUPPORT_PHONE: process.env.NEXT_PUBLIC_SUPPORT_PHONE,
  NEXT_PUBLIC_SUPPORT_EMAIL: process.env.NEXT_PUBLIC_SUPPORT_EMAIL,
  NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
});

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid public environment configuration: ${issues}`);
}

export const clientEnv = parsed.data;
