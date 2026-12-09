import express from "express";
import { ObjectId } from "mongodb";
import { fileURLToPath } from "node:url";

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function field(body, key, limit) {
  const value = body?.[key];
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > limit
  ) {
    fail(400, `Enter a ${key} between 1 and ${limit} characters.`);
  }
  return value.trim();
}

export function createApp(handoffs) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "12kb" }));
  app.get("/api/handoffs", async (_req, res) => {
    res.json(await handoffs.find().sort({ createdAt: -1, _id: -1 }).toArray());
  });
  app.post("/api/handoffs", async ({ body }, res) => {
    const title = field(body, "title", 100);
    const note = field(body, "note", 800);
    const author = field(body, "author", 60);
    if (!["Routine", "Urgent"].includes(body.priority))
      fail(400, "Choose a valid priority.");
    const item = {
      title,
      note,
      author,
      priority: body.priority,
      status: "Open",
      createdAt: new Date(),
    };
    const { insertedId } = await handoffs.insertOne(item);
    res.status(201).json({ ...item, _id: insertedId });
  });
  app.patch("/api/handoffs/:id", async ({ params, body }, res) => {
    if (!/^[a-f\d]{24}$/i.test(params.id)) fail(400, "Invalid handoff ID.");
    const _id = new ObjectId(params.id);
    const status = body?.status;
    let expected;
    let changes;
    if (status === "Claimed") {
      expected = "Open";
      changes = {
        status,
        owner: field(body, "owner", 60),
        claimedAt: new Date(),
      };
    } else if (status === "Resolved") {
      expected = "Claimed";
      changes = {
        status,
        resolution: field(body, "resolution", 800),
        resolvedAt: new Date(),
      };
    } else {
      fail(400, "Choose Claimed or Resolved.");
    }
    const item = await handoffs.findOneAndUpdate(
      { _id, status: expected },
      { $set: changes },
      { returnDocument: "after" },
    );
    if (!item) {
      if (!(await handoffs.findOne({ _id }, { projection: { _id: 1 } })))
        fail(404, "Handoff was not found.");
      fail(
        409,
        "The status has changed. Refresh the board to see the latest handoff.",
      );
    }
    res.json(item);
  });
  app.use("/api", (_req, res) =>
    res.status(404).json({ error: "Unknown API route." }),
  );
  app.use(
    express.static(fileURLToPath(new URL("../public/", import.meta.url))),
  );
  app.use((err, _req, res, _next) => {
    const status = err.status ?? 500;
    const message =
      err.type === "entity.parse.failed" ? "Invalid JSON." : err.message;
    if (status >= 500) console.error(err.name);
    res
      .status(status)
      .json({
        error:
          status >= 500 ? "Unable to access the board. Try again." : message,
      });
  });
  return app;
}
