import mongoose from "mongoose";
import app from "./app";
import { env } from "./config/env";
import { connectDb } from "./config/db";

async function main() {
  await connectDb();

    const server = app.listen(env.PORT, env.HOST, () => {
    console.log(`API listening on ${env.HOST}:${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = () => {
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});