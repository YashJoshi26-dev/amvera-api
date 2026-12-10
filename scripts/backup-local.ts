
import { MongoClient } from "mongodb";
import { EJSON } from "bson";
import fs from "node:fs/promises";
import path from "node:path";

const LOCAL_URI = "mongodb://127.0.0.1:27017";
const DATABASE = "amvera";

const COLLECTIONS = [
  "products",
  "orders",
  "users",
  "contactmessages",
];

async function backup() {
  const client = new MongoClient(LOCAL_URI);

  try {
    await client.connect();

    const db = client.db(DATABASE);
    const backupDir = path.resolve(
      `../amvera-backup-${new Date()
        .toISOString()
        .replace(/[:.]/g, "-")}`
    );

    await fs.mkdir(backupDir, { recursive: true });

    const manifest: Record<string, number> = {};

    for (const name of COLLECTIONS) {
      const collection = db.collection(name);
      const documents = await collection.find({}).toArray();

      const output = path.join(backupDir, `${name}.json`);

      await fs.writeFile(
        output,
        EJSON.stringify(documents, { relaxed: false, indent: 2 }),
        "utf8"
      );

      manifest[name] = documents.length;

      console.log(`${name}: ${documents.length} documents backed up`);
    }

    await fs.writeFile(
      path.join(backupDir, "manifest.json"),
      JSON.stringify(manifest, null, 2),
      "utf8"
    );

    console.log("\nBACKUP SUCCESSFUL");
    console.log("Backup location:", backupDir);
    console.log("Total documents:", Object.values(manifest).reduce((a, b) => a + b, 0));
  } catch (error) {
    console.error("BACKUP FAILED:", error);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}

backup();
