import { Schema, model } from "mongoose";

const contactMessageSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String },
    message: { type: String, required: true },
    status: { type: String, enum: ["new", "handled"], default: "new", index: true },
  },
  { timestamps: true }
);

export const ContactMessage = model("ContactMessage", contactMessageSchema);