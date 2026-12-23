import { z } from "zod";
import { optionalText } from "@/modules/identity/schemas";
export const reviewSchema = z.object({ rating: z.coerce.number("Choose a rating").int().min(1, "Choose a rating").max(5), comment: optionalText(1000) });
