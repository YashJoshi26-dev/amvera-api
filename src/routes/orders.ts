import { Router } from "express";
import { randomBytes } from "node:crypto";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { Product } from "../models/Product";
import { Order } from "../models/Order";
import { computeTotals } from "../lib/pricing";
import { notifyOrderPlaced } from "../lib/orderEmail";
import { HttpError } from "../middleware/error";
import { optionalAuth, requireAuth } from "../middleware/auth";

const router = Router();

const MAX_QTY = 10;
const PHONE = /^[6-9]\d{9}$/;

// Response me ye fields nahi jayenge
const OWN_ORDER_FIELDS = "-_id -__v -user -items.product";
const TRACKED_ORDER_FIELDS = `${OWN_ORDER_FIELDS} -customer -shipping.address`;

const orderLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many orders. Please try again later." },
});

const trackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many attempts. Please try again later." },
});

const orderSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(80),
  phone: z.string().regex(PHONE, "Enter a valid 10-digit mobile number"),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(120),
  address: z.string().trim().min(10, "Enter your complete address").max(300),
  city: z.string().trim().min(2, "Enter your city").max(60),
  state: z.string().trim().min(2, "Enter your state").max(60),
  pincode: z.string().regex(/^[1-9]\d{5}$/, "Enter a valid 6-digit pincode"),
  payment: z.literal("cod"),
  items: z
    .array(
      z.object({
        id: z.string().regex(/^[a-f\d]{24}$/i, "Invalid product"),
        qty: z.number().int().min(1).max(MAX_QTY),
      })
    )
    .min(1, "Cart is empty")
    .max(30),
});

const trackSchema = z.object({
  orderId: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^AMV-[A-F0-9]{10}$/, "Enter a valid order ID"),
  phone: z.string().regex(PHONE, "Enter a valid 10-digit mobile number"),
});

router.post("/", orderLimiter, optionalAuth, async (req, res) => {
  const data = orderSchema.parse(req.body);

  const qtyById = new Map<string, number>();
  for (const { id, qty } of data.items) {
    qtyById.set(id, Math.min(MAX_QTY, (qtyById.get(id) ?? 0) + qty));
  }

  const products = await Product.find({ _id: { $in: [...qtyById.keys()] } });
  if (products.length !== qtyById.size) {
    throw new HttpError(409, "An item in your cart is no longer available");
  }
  const unavailable = products.find((p) => !p.inStock);
  if (unavailable) {
    throw new HttpError(409, `${unavailable.name} is out of stock`);
  }

  const lines = products.map((p) => ({ product: p, qty: qtyById.get(p.id)! }));
  const totals = computeTotals(
    lines.map(({ product, qty }) => ({ price: product.price, mrp: product.mrp, qty }))
  );

  const orderId = `AMV-${randomBytes(5).toString("hex").toUpperCase()}`;

  await Order.create({
    orderId,
    user: res.locals.userId,
    customer: { name: data.name, phone: data.phone, email: data.email },
    shipping: {
      address: data.address,
      city: data.city,
      state: data.state,
      pincode: data.pincode,
    },
    items: lines.map(({ product, qty }) => ({
      product: product._id,
      name: product.name,
      weight: product.weight,
      price: product.price,
      mrp: product.mrp,
      qty,
    })),
    payment: { method: data.payment },
    totals: {
      subtotal: totals.subtotal,
      extraDiscount: totals.extraDiscount,
      shipping: totals.shipping,
      total: totals.total,
    },
  });

  // Fire-and-forget: response mail ka wait nahi karta
  void notifyOrderPlaced({
    orderId,
    customer: { name: data.name, phone: data.phone, email: data.email },
    shipping: {
      address: data.address,
      city: data.city,
      state: data.state,
      pincode: data.pincode,
    },
    items: lines.map(({ product, qty }) => ({
      name: product.name,
      weight: product.weight,
      price: product.price,
      qty,
    })),
    totals: {
      subtotal: totals.subtotal,
      extraDiscount: totals.extraDiscount,
      shipping: totals.shipping,
      total: totals.total,
    },
    paymentMethod: data.payment,
  });

  res.status(201).json({ orderId, total: totals.total });
});

router.get("/mine", requireAuth, async (_req, res) => {
  const orders = await Order.find({ user: res.locals.userId })
    .sort({ createdAt: -1 })
    .limit(50)
    .select(OWN_ORDER_FIELDS)
    .lean();
  res.json({ orders });
});

router.post("/track", trackLimiter, async (req, res) => {
  const { orderId, phone } = trackSchema.parse(req.body);

  const order = await Order.findOne({ orderId, "customer.phone": phone })
    .select(TRACKED_ORDER_FIELDS)
    .lean();
  if (!order) throw new HttpError(404, "No order found with these details");

  res.json({ order });
});

export default router;