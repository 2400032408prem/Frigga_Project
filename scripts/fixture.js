import { MongoMemoryServer } from "mongodb-memory-server-core";
import { MongoClient } from "mongodb";
import { once } from "node:events";
import { resolve } from "node:path";
import { createApp } from "../server/app.js";

export async function openFixture() {
  const mongo = await MongoMemoryServer.create({
    binary: { downloadDir: resolve(".cache/mongodb") },
  });
  const client = new MongoClient(mongo.getUri());
  let server;
  async function close() {
    try {
      if (server?.listening)
        await new Promise((resolve) => server.close(resolve));
    } finally {
      try {
        await client.close();
      } finally {
        await mongo.stop();
      }
    }
  }
  try {
    await client.connect();
    const collection = client.db("relay_test").collection("handoffs");
    server = createApp(collection).listen(0, "127.0.0.1");
    await once(server, "listening");
    return {
      collection,
      url: "http://127.0.0.1:" + server.address().port,
      close,
    };
  } catch (error) {
    await close();
    throw error;
  }
}
