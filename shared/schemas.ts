import { z } from "zod";
import { MEASURE_HARD_MAX } from "./measure";

import type { Lang } from "./lang";
export type { Lang } from "./lang";

export const ulidSchema = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/, "invalid id");

export const loginSchema = z.object({
  userId: z.string().min(1).max(64),
  pin: z.string().regex(/^\d{4,6}$/),
});

export const customerInputSchema = z.object({
  customerNo: z.number().int().min(1).max(999999),
  name: z.string().trim().min(1).max(80),
  phone: z.string().regex(/^91[6-9]\d{9}$/).nullable(),
  area: z.string().trim().max(60).default(""),
  notes: z.string().trim().max(500).default(""),
});
export type CustomerInput = z.infer<typeof customerInputSchema>;

export const measurementInputSchema = z.object({
  customerId: ulidSchema,
  garmentTypeId: z.string().min(1).max(64),
  values: z
    .record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{0,31}$/), z.number().min(0).max(MEASURE_HARD_MAX))
    .refine((v) => Object.keys(v).length <= 40, "too many fields"),
  notes: z.string().trim().max(500).default(""),
  takenAt: z.number().int().positive().optional(),
});
export type MeasurementInput = z.infer<typeof measurementInputSchema>;

export const searchSchema = z.object({ q: z.string().max(80) });
export const checkPhoneSchema = z.object({ phone: z.string().max(20), excludeId: z.string().max(64).optional() });

// ---- API response shapes (shared so the client is typed) ----

export type GarmentField = { key: string; label_mr: string; label_hi: string; label_en: string; hidden?: boolean };

export type GarmentType = {
  id: string;
  key: string;
  labelMr: string;
  labelHi: string;
  labelEn: string;
  fields: GarmentField[];
  sortOrder: number;
};

export type Customer = {
  id: string;
  customerNo: number;
  name: string;
  phone: string | null;
  area: string;
  notes: string;
  createdAt: number;
  updatedAt: number;
};

export type Measurement = {
  id: string;
  customerId: string;
  garmentTypeId: string;
  values: Record<string, number>;
  notes: string;
  takenAt: number;
  createdBy: string;
};

export type CustomerProfile = {
  customer: Customer;
  latest: Measurement[]; // latest per garment type
  counts: Record<string, number>; // number of saved sets per garment type
};

export type Me = {
  user: { id: string; name: string; role: "owner" | "staff" };
  shop: { id: string; name: string; nameMr: string; defaultLang: Lang };
};

export type LoginShop = {
  name: string;
  nameMr: string;
  defaultLang: Lang;
  users: { id: string; name: string }[];
};

export type ApiError = { error: string; [k: string]: unknown };
