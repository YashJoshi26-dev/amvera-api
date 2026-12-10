import { Router, type RequestHandler } from "express";
import multer from "multer";
import { z } from "zod";
import { Order } from "../models/Order";
import { Product } from "../models/Product";
import { requireAdmin } from "../middleware/auth";
import { HttpError } from "../middleware/error";
import {
  MAX_IMAGE_BYTES,
  deleteImages,
  detectImageExt,
  isImageStorageConfigured,
  publicIdFromUrl,
  uploadImage,
} from "../lib/cloudinary";

const router = Router();
router.use(requireAdmin);

const OBJECT_ID = /^[a-f\d]{24}$/i;
const ORDER_ID = /^AMV-[A-F0-9]{10}$/;
const ORDER_FIELDS = "-_id -__v -user -items.product";

const ORDER_STATUSES = ["placed", "confirmed", "shipped", "delivered", "cancelled"] as const;

// target status -> kin statuses se aana allowed hai
const ALLOWED_FROM = {
  confirmed: ["placed"],
  shipped: ["confirmed"],
  delivered: ["shipped"],
  cancelled: ["placed", "confirmed"],
} as const;

type TargetStatus = keyof typeof ALLOWED_FROM;

const isDuplicateKey = (err: unknown): boolean =>
  typeof err === "object" && err !== null && "code" in err && err.code === 11000;

const parseId = (id: string): string => {
  if (!OBJECT_ID.test(id)) throw new HttpError(400, "Invalid id");
  return id;
};

/* ---------------------------- Orders ---------------------------- */

const orderListQuery = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

router.get("/orders", async (req, res) => {
  const { status, page, limit } = orderListQuery.parse(req.query);
  const filter = status ? { status } : {};

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select(ORDER_FIELDS)
      .lean(),
    Order.countDocuments(filter),
  ]);

  res.json({ orders, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

const statusSchema = z.object({
  status: z.enum(["confirmed", "shipped", "delivered", "cancelled"]),
});

router.patch("/orders/:orderId/status", async (req, res) => {
  const { orderId } = req.params;
  if (!ORDER_ID.test(orderId)) throw new HttpError(400, "Invalid order ID");

  const { status } = statusSchema.parse(req.body);
  const target: TargetStatus = status;

  const update: Record<string, string> = { status };
  // Abhi sirf COD hai: delivery par payment collect ho chuka maana jayega
  if (target === "delivered") update["payment.status"] = "paid";

  // Filter me current status hai, isliye do admin ek saath badlein to bhi sirf ek jeetega
  const order = await Order.findOneAndUpdate(
    { orderId, status: { $in: ALLOWED_FROM[target] } },
    { $set: update },
    { new: true }
  )
    .select(ORDER_FIELDS)
    .lean();

  if (!order) {
    const exists = await Order.exists({ orderId });
    if (!exists) throw new HttpError(404, "Order not found");
    throw new HttpError(409, `This order cannot be moved to "${status}" from its current status`);
  }

  res.json({ order });
});

/* --------------------------- Products --------------------------- */

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const imagesField = z
  .array(z.string().refine((u) => publicIdFromUrl(u) !== null, "Invalid image"))
  .max(6, "Maximum 6 images");

const productFields = z.object({
  name: z.string().trim().min(2, "Enter product name").max(120),
  weight: z.string().trim().min(1, "Enter weight").max(30),
  price: z.number().int("Price must be a whole number").min(1).max(1_000_000),
  mrp: z.number().int("MRP must be a whole number").min(1).max(1_000_000),
  category: z
    .string()
    .trim()
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Category must be a lowercase slug, e.g. dry-fruits-nuts"),
  images: imagesField,
  description: z.string().trim().max(3000, "Description is too long"),
  highlights: z.array(z.string().trim().min(1).max(200)).max(10, "Maximum 10 highlights"),
  details: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(40),
        value: z.string().trim().min(1).max(200),
      })
    )
    .max(12, "Maximum 12 detail rows"),
  bestSeller: z.boolean(),
  inStock: z.boolean(),
});

const createSchema = productFields
  .extend({
    images: imagesField.default([]),
    description: productFields.shape.description.default(""),
    highlights: productFields.shape.highlights.default([]),
    details: productFields.shape.details.default([]),
    bestSeller: z.boolean().default(false),
    inStock: z.boolean().default(true),
  })
  .refine((p) => p.mrp >= p.price, {
    message: "MRP cannot be less than price",
    path: ["mrp"],
  });

// slug update nahi hota: product URLs SEO ke liye stable rehne chahiye
const updateSchema = productFields.partial().strict();

router.post("/products", async (req, res) => {
  const data = createSchema.parse(req.body);

  const slug = slugify(`${data.name} ${data.weight.replace(/\s+/g, "")}`);
  if (!slug) throw new HttpError(422, "Invalid product name");

  try {
    const product = await Product.create({
      ...data,
      images: [...new Set(data.images)],
      slug,
    });
    res.status(201).json({ product });
  } catch (err) {
    if (isDuplicateKey(err)) {
      throw new HttpError(409, "A product with this name and weight already exists");
    }
    throw err;
  }
});

router.patch("/products/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const patch = updateSchema.parse(req.body);

  const product = await Product.findById(id);
  if (!product) throw new HttpError(404, "Product not found");

  const previousImages = [...product.images];

  product.set(patch);
  if (patch.images) product.images.splice(0, product.images.length, ...new Set(patch.images));

  if (product.mrp < product.price) {
    throw new HttpError(422, "MRP cannot be less than price");
  }

  await product.save();

  if (patch.images) {
    const removed = previousImages.filter((url) => !product.images.includes(url));
    void deleteImages(removed);
  }

  res.json({ product });
});

router.delete("/products/:id", async (req, res) => {
  const deleted = await Product.findByIdAndDelete(parseId(req.params.id));
  if (!deleted) throw new HttpError(404, "Product not found");

  void deleteImages([...deleted.images]);
  res.status(204).end();
});

/* ---------------------------- Uploads --------------------------- */

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
}).single("image");

const uploadMiddleware: RequestHandler = (req, res, next) => {
  upload(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      const tooLarge = err.code === "LIMIT_FILE_SIZE";
      next(
        new HttpError(
          tooLarge ? 413 : 400,
          tooLarge ? "Image must be under 3 MB" : "Invalid upload"
        )
      );
      return;
    }
    next(err);
  });
};

router.post("/uploads", uploadMiddleware, async (req, res) => {
  if (!isImageStorageConfigured()) {
    throw new HttpError(503, "Image storage is not configured");
  }
  if (!req.file) throw new HttpError(400, "No image uploaded");
  if (!detectImageExt(req.file.buffer)) {
    throw new HttpError(415, "Only JPG, PNG or WebP images are allowed");
  }

  const url = await uploadImage(req.file.buffer);
  res.status(201).json({ url });
});

export default router;