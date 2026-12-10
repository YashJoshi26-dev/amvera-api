import { Schema, model } from "mongoose";

const detailSchema = new Schema(
  {
    label: { type: String, required: true, trim: true },
    value: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const productSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    weight: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    mrp: { type: Number, required: true, min: 0 },
    category: { type: String, required: true, index: true },
    images: { type: [String], default: [] },
    description: { type: String, default: "", trim: true },
    highlights: { type: [String], default: [] },
    details: { type: [detailSchema], default: [] },
    bestSeller: { type: Boolean, default: false },
    inStock: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    toJSON: {
      versionKey: false,
      transform: (_doc, ret: Record<string, unknown>) => {
        const { _id, createdAt, updatedAt, images, ...rest } = ret;
        const list = Array.isArray(images) ? (images as string[]) : [];
        // `image` = primary image (cards me kaam aata hai)
        return { id: String(_id), ...rest, images: list, image: list[0] };
      },
    },
  }
);

export const Product = model("Product", productSchema);