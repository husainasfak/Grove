// Dev-only MongoDB with persistent data in ./.data/db (no install needed). Use Atlas/local Mongo in production.
import { MongoMemoryServer } from "mongodb-memory-server";
import { mkdirSync } from "fs";

mkdirSync(".data/db", { recursive: true });
MongoMemoryServer.create({ instance: { port: 27017, dbPath: ".data/db", storageEngine: "wiredTiger" }, binary: { version: "7.0.14" } })
  .then(() => console.log("mongodb on :27017 (.data/db)"));
