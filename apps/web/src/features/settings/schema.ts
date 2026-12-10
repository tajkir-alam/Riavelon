import { z } from "zod";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");

export const EmployeeSchema = z
  .object({
    name: z.string().trim().min(1, "Give your employee a name").max(40),
    role: z.string().trim().min(2).max(80),
    hue: z.number().int().min(0).max(359),
    trust: z.enum(["supervised", "trusted", "autonomous"]),
    timezone: z.string().refine((tz) => {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, "Unknown timezone"),
    workStart: time,
    workEnd: time,
    monthlySalary: z.number().min(0).max(1_000_000),
    minutesPerPost: z.number().int().min(1).max(600),
    minutesPerDesign: z.number().int().min(1).max(600),
    minutesPerVideo: z.number().int().min(1).max(2400),
  })
  .refine((e) => e.workStart < e.workEnd, { message: "The shift must end after it starts", path: ["workEnd"] });

export type EmployeeInput = z.infer<typeof EmployeeSchema>;
