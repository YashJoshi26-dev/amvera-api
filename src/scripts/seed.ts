import mongoose from "mongoose";
import { connectDb } from "../config/db";
import { Product } from "../models/Product";

const STORAGE = "Store in an airtight container in a cool, dry place away from sunlight.";

const SEED = [
  {
    slug: "premium-california-almonds-500g",
    name: "Premium California Almonds",
    weight: "500 g",
    price: 449,
    mrp: 599,
    category: "dry-fruits-nuts",
    bestSeller: true,
    inStock: true,
    description:
      "Crunchy, naturally sweet almonds from California. Great as a daily snack, soaked overnight, or in sweets, shakes and festive cooking.",
    highlights: ["Hand-selected, uniform size", "Crisp and fresh", "Packed to stay fresh"],
    details: [
      { label: "Origin", value: "California, USA" },
      { label: "Storage", value: STORAGE },
    ],
  },
  {
    slug: "whole-cashews-w320-500g",
    name: "Whole Cashews W320",
    weight: "500 g",
    price: 529,
    mrp: 699,
    category: "dry-fruits-nuts",
    bestSeller: true,
    inStock: true,
    description:
      "Whole, creamy W320 grade cashews with a mild buttery taste. Perfect for snacking, curries, kheer and gifting.",
    highlights: ["W320 whole grade", "Creamy and mildly sweet", "Ideal for cooking and snacking"],
    details: [{ label: "Storage", value: STORAGE }],
  },
  {
    slug: "kashmiri-saffron-1g",
    name: "Kashmiri Saffron",
    weight: "1 g",
    price: 399,
    mrp: 499,
    category: "spices",
    bestSeller: true,
    inStock: true,
    description:
      "Fragrant saffron threads for biryani, kheer, desserts and milk. A few strands are enough to add colour and aroma.",
    highlights: ["Deep colour and aroma", "Use a few strands per dish", "Sealed pack"],
    details: [
      { label: "Origin", value: "Kashmir, India" },
      { label: "Storage", value: STORAGE },
    ],
  },
  {
    slug: "iranian-pistachios-250g",
    name: "Iranian Pistachios",
    weight: "250 g",
    price: 379,
    mrp: 480,
    category: "dry-fruits-nuts",
    bestSeller: true,
    inStock: true,
    description:
      "Rich, lightly roasted pistachios with a distinct flavour. Enjoy them as a snack or use in desserts and garnishes.",
    highlights: ["Rich, nutty flavour", "Great for desserts and garnish", "Freshly packed"],
    details: [
      { label: "Origin", value: "Iran" },
      { label: "Storage", value: STORAGE },
    ],
  },
  {
    slug: "green-cardamom-100g",
    name: "Green Cardamom",
    weight: "100 g",
    price: 299,
    mrp: 360,
    category: "spices",
    inStock: true,
    description:
      "Aromatic whole green cardamom pods for chai, sweets, biryani and everyday cooking.",
    highlights: ["Strong natural aroma", "Whole pods", "Airtight pack"],
    details: [{ label: "Storage", value: STORAGE }],
  },
  {
    slug: "medjool-dates-500g",
    name: "Medjool Dates",
    weight: "500 g",
    price: 549,
    mrp: 650,
    category: "figs-dates",
    inStock: true,
    description:
      "Soft, large Medjool dates with a caramel-like sweetness. A natural treat on their own or in shakes and desserts.",
    highlights: ["Soft and juicy", "Large size", "Naturally sweet"],
    details: [{ label: "Storage", value: "Keep in a cool, dry place. Refrigerate for longer freshness." }],
  },
  {
    slug: "walnut-kernels-500g",
    name: "Walnut Kernels",
    weight: "500 g",
    price: 499,
    mrp: 620,
    category: "dry-fruits-nuts",
    inStock: false,
    description:
      "Shelled walnut kernels with a mild, earthy taste. Good for snacking, baking and salads.",
    highlights: ["Shelled and ready to eat", "Mild, earthy flavour"],
    details: [{ label: "Storage", value: STORAGE }],
  },
  {
    slug: "premium-mixed-seeds-400g",
    name: "Premium Mixed Seeds",
    weight: "400 g",
    price: 349,
    mrp: 420,
    category: "seeds",
    inStock: true,
    description:
      "A ready-to-use mix of seeds for breakfast bowls, salads, smoothies and baking.",
    highlights: ["Ready-to-use mix", "Sprinkle on bowls and salads", "Resealable pack"],
    details: [{ label: "Storage", value: STORAGE }],
  },
];

async function main() {
  await connectDb();
  const result = await Product.bulkWrite(
    SEED.map((p) => ({
      updateOne: { filter: { slug: p.slug }, update: { $set: p }, upsert: true },
    }))
  );
  console.log(`Seeded: ${result.upsertedCount} new, ${result.modifiedCount} updated`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});