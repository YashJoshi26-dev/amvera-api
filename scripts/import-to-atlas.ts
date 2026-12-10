
import { MongoClient } from "mongodb";
import { EJSON } from "bson";
import dns from "node:dns";
import fs from "node:fs/promises";
import path from "node:path";
import { env } from "../src/config/env";

dns.setServers(["8.8.8.8", "1.1.1.1"]);

const COLLECTIONS = [
  "products",
  "orders",
  "users",
  "contactmessages",
];

async function migrate() {
  const client = new MongoClient(env.MONGODB_URI);
  let session: ReturnType<typeof client.startSession> | undefined;

  try {
    const parent = path.resolve("..");
    const folders = await fs.readdir(parent, { withFileTypes: true });

    const backups = await Promise.all(
      folders
        .filter((f) => f.isDirectory() && f.name.startsWith("amvera-backup-"))
        .map(async (f) => ({
          name: f.name,
          time: (await fs.stat(path.join(parent, f.name))).mtimeMs,
        }))
    );

    backups.sort((a, b) => b.time - a.time);

    if (!backups.length) {
      throw new Error("Backup folder not found.");
    }

    const backupDir = path.join(parent, backups[0].name);
    console.log("BACKUP:", backupDir);

    const manifest = JSON.parse(
      await fs.readFile(path.join(backupDir, "manifest.json"), "utf8")
    );

    const data: Record<string, any[]> = {};

    for (const name of COLLECTIONS) {
      if (typeof manifest[name] !== "number") {
        throw new Error(`Invalid manifest entry: ${name}`);
      }

      const raw = await fs.readFile(
        path.join(backupDir, `${name}.json`),
        "utf8"
      );

      const documents = EJSON.parse(raw);

      if (!Array.isArray(documents)) {
        throw new Error(`Invalid backup file: ${name}.json`);
      }

      if (documents.length !== manifest[name]) {
        throw new Error(`Backup count mismatch: ${name}`);
      }

      data[name] = documents;

      console.log(`BACKUP VERIFIED — ${name}: ${documents.length}`);
    }

    await client.connect();

    const db = client.db();

    if (db.databaseName !== "amvera") {
      throw new Error(`Wrong destination database: ${db.databaseName}`);
    }

    console.log("\nATLAS DATABASE:", db.databaseName);

    for (const name of COLLECTIONS) {
      const count = await db.collection(name).countDocuments();

      console.log(`ATLAS BEFORE — ${name}: ${count}`);

      if (count !== 0) {
        throw new Error(
          `Atlas collection ${name} is not empty. Import stopped.`
        );
      }
    }

    const existing = await db.listCollections().toArray();
    const existingNames = new Set(existing.map((c) => c.name));

    for (const name of COLLECTIONS) {
      if (!existingNames.has(name)) {
        await db.createCollection(name);
      }
    }

    session = client.startSession();

    await session.withTransaction(async () => {
      for (const name of COLLECTIONS) {
        const documents = data[name];

        if (documents.length > 0) {
          await db.collection(name).insertMany(documents, {
            session,
            ordered: true,
          });
        }

        console.log(`IMPORTED — ${name}: ${documents.length}`);
      }
    });

    console.log("\nFINAL ATLAS COUNTS:");

    let total = 0;

    for (const name of COLLECTIONS) {
      const count = await db.collection(name).countDocuments();
      console.log(`${name}: ${count}`);

      if (count !== manifest[name]) {
        throw new Error(`Final count mismatch: ${name}`);
      }

      total += count;
    }

    console.log("\nMIGRATION SUCCESSFUL");
    console.log("TOTAL DOCUMENTS:", total);
  } catch (error) {
    console.error("\nMIGRATION FAILED:", error);
    process.exitCode = 1;
  } finally {
    if (session) await session.endSession();
    await client.close();
  }
}

migrate();
