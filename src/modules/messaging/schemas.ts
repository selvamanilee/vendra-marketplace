import { z } from "zod";

export const messageBody = z.string().trim().min(1, "Write a message").max(2000);
export const startConversationSchema = z.object({ listingId: z.string().min(1), body: messageBody });
export const sendMessageSchema = z.object({ body: messageBody });
export const pollSchema = z.object({ after: z.iso.datetime().optional() });
