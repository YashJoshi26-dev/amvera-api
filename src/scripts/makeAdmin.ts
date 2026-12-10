import mongoose from "mongoose";
import { connectDb } from "../config/db";
import { User } from "../models/User";

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    console.error("Usage: npm run make-admin -- user@example.com");
    process.exit(1);
  }

  await connectDb();
  const user = await User.findOneAndUpdate({ email }, { role: "admin" });

  if (!user) {
    console.error(`No user found with email ${email}. Register on the site first.`);
    process.exitCode = 1;
  } else {
    console.log(`${email} is now an admin`);
  }
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});