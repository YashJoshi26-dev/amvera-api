import { Router } from "express";
import { z } from "zod";
import { Product } from "../models/Product";
import { HttpError } from "../middleware/error";

const router = Router();

const OBJECT_ID = /^[a-f\d]{24}$/i;
const MAX_IDS = 30;

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const listQuery = z.object({
  category: z.string().trim().max(120).optional(),
  q: z.string().trim().max(60).optional(),
  ids: z.string().max(800).optional(),
});

router.get("/", async (req, res) => {
  const { category, q, ids } = listQuery.parse(req.query);
  const filter: Record<string, unknown> = {};

  if (category && category !== "all") {
    const list = category.split(",").map((c) => c.trim()).filter(Boolean);
    if (list.length === 1) filter.category = list[0];
    else if (list.length > 1) filter.category = { $in: list };
  }
  if (q) filter.name = { $regex: escapeRegex(q), $options: "i" };
  if (ids) {
    const list = ids.split(",").filter(Boolean);
    if (list.length > MAX_IDS || !list.every((id) => OBJECT_ID.test(id))) {
      throw new HttpError(400, "Invalid ids");
    }
    filter._id = { $in: list };
  }

  const products = await Product.find(filter).sort({ bestSeller: -1, createdAt: 1 });
  res.json({ products });
});

router.get("/:slug", async (req, res) => {
  const product = await Product.findOne({ slug: req.params.slug });
  if (!product) throw new HttpError(404, "Product not found");
  res.json({ product });
});

export default router;