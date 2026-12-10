import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { connectDb } from "../config/db";
import { User } from "../models/User";

async function main() {
  const email = "amveranutsspicespvtltd@gmail.com";

  await connectDb();

  const user = await User.findOne({ email });

  if (!user) {
    throw new Error("Owner account not found");
  }

  const rl = readline.createInterface({ input, output });

  try {
    const password = await rl.question("Enter new password: ");

    if (password.length < 8 || password.length > 72) {
      throw new Error("Password must be 8–72 characters");
    }

    user.passwordHash = await bcrypt.hash(password, 12);
    await user.save();

    console.log("Password updated successfully.");
    console.log("Account role:", user.role);
  } finally {
    rl.close();
    await mongoose.disconnect();
  }
}

main().catch(async (error) => {
  console.error(error.message);
  await mongoose.disconnect();
  process.exit(1);
});