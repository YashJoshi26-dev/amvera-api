import { Schema, model } from "mongoose";

const orderSchema = new Schema(
  {
       orderId: { type: String, required: true, unique: true },
    user: { type: Schema.Types.ObjectId, ref: "User", index: true },
    customer: {
      name: { type: String, required: true },
      phone: { type: String, required: true },
      email: { type: String, required: true },
    },
    
    shipping: {
      address: { type: String, required: true },
      city: { type: String, required: true },
      state: { type: String, required: true },
      pincode: { type: String, required: true },
    },
    items: [
      {
        product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
        name: { type: String, required: true },
        weight: { type: String, required: true },
        price: { type: Number, required: true },
        mrp: { type: Number, required: true },
        qty: { type: Number, required: true, min: 1 },
        _id: false,
      },
    ],
    payment: {
      method: { type: String, enum: ["cod", "online"], required: true },
      status: { type: String, enum: ["pending", "paid", "failed"], default: "pending" },
    },
    totals: {
      subtotal: { type: Number, required: true },
      extraDiscount: { type: Number, required: true },
      shipping: { type: Number, required: true },
      total: { type: Number, required: true },
    },
    status: {
      type: String,
      enum: ["placed", "confirmed", "shipped", "delivered", "cancelled"],
      default: "placed",
      index: true,
    },
  },
  { timestamps: true }
);

export const Order = model("Order", orderSchema);