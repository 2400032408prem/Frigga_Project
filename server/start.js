import { MongoClient } from "mongodb";
import { createApp } from "./app.js";

const client = new MongoClient(
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017",
  { serverSelectionTimeoutMS: 5000 },
);
try {
  await client.connect();
  const collection = client
    .db(process.env.MONGODB_DB || "relay")
    .collection("handoffs");
  await collection.createIndex({ createdAt: -1, _id: -1 });
  const port = Number(process.env.PORT || 3000);
  const server = createApp(collection).listen(port, "127.0.0.1", () =>
    console.log(`Relay is running at http://127.0.0.1:${port}`),
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => server.close(() => client.close()));
} catch {
  console.error(
    "Startup failed. Check the MongoDB connection and database permissions.",
  );
  await client.close();
  process.exitCode = 1;
}
