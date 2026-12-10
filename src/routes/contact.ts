import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { env } from "../config/env";
import { sendMail } from "../lib/mailer";
import { ContactMessage } from "../models/ContactMessage";

const router = Router();

const limiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many messages. Please try again later." },
});

const contactSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Enter your name")
    .max(80)
    .transform((s) => s.replace(/\s+/g, " ")),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(120),
  phone: z
    .string()
    .trim()
    .regex(/^([6-9]\d{9})?$/, "Enter a valid 10-digit mobile number")
    .optional(),
  message: z.string().trim().min(10, "Message is too short").max(2000),
  website: z.string().optional(), // honeypot: sirf bots bharte hain
});

router.post("/", limiter, async (req, res) => {
  const data = contactSchema.parse(req.body);

  if (data.website) {
    res.status(201).json({ ok: true });
    return;
  }

  // DB me pehle save: SMTP na ho ya fail ho, message kho nahi jayega
  await ContactMessage.create({
    name: data.name,
    email: data.email,
    phone: data.phone || undefined,
    message: data.message,
  });

  if (env.ADMIN_EMAIL) {
    sendMail({
      to: env.ADMIN_EMAIL,
      replyTo: data.email,
      subject: `Website enquiry from ${data.name}`,
      text: [
        "New message from the website contact form",
        "",
        `Name: ${data.name}`,
        `Email: ${data.email}`,
        ...(data.phone ? [`Phone: ${data.phone}`] : []),
        "",
        data.message,
      ].join("\n"),
    }).catch((err) => console.error("[mail] contact notify failed:", err));
  }

  res.status(201).json({ ok: true });
});

export default router;