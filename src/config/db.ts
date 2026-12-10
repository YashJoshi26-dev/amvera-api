import mongoose from "mongoose";
import dns from "node:dns";
import { env } from "./env";

dns.setServers(["8.8.8.8", "1.1.1.1"]);

export async function connectDb(): Promise<void> {
  mongoose.set("strictQuery", true);
  await mongoose.connect(env.MONGODB_URI);
  console.log("MongoDB connected");
}