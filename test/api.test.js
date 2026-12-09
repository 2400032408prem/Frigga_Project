import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { ObjectId } from "mongodb";
import { openFixture } from "../scripts/fixture.js";

let fixture;
before(async () => {
  fixture = await openFixture();
});
after(async () => {
  await fixture?.close();
});
const sample = {
  title: " Inspect queue lag ",
  note: "Check the retry count after the batch.",
  author: "Sam",
  priority: "Urgent",
};
function send(method, path = "", data) {
  return fetch(fixture.url + "/api/handoffs" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}
test("creates, lists, claims once under contention, resolves and persists the handoff", async () => {
  const created = await send("POST", "", sample);
  assert.equal(created.status, 201);
  const item = await created.json();
  const path = "/" + item._id;
  assert.equal(item.title, sample.title.trim());
  assert.equal((await (await send("GET")).json())[0]._id, item._id);
  assert.equal(
    (await send("PATCH", path, { status: "Resolved", resolution: "too soon" }))
      .status,
    409,
  );
  const claims = await Promise.all(
    ["Lee", "Kai"].map((owner) =>
      send("PATCH", path, { status: "Claimed", owner }),
    ),
  );
  assert.deepEqual(claims.map((x) => x.status).sort(), [200, 409]);
  const winner = await claims.find((x) => x.ok).json();
  assert.equal(
    (await send("PATCH", path, { status: "Resolved", resolution: " " })).status,
    400,
  );
  const resolved = await send("PATCH", path, {
    status: "Resolved",
    resolution: "Queue drained.",
  });
  assert.equal(resolved.status, 200);
  const stored = await fixture.collection.findOne({
    _id: new ObjectId(item._id),
  });
  assert.equal(stored.owner, winner.owner);
  assert.equal(stored.resolution, "Queue drained.");
  assert.equal(stored.status, "Resolved");
  assert.ok(stored.resolvedAt instanceof Date);
});
test("rejects invalid fields without writing to MongoDB", async () => {
  const before = await fixture.collection.countDocuments();
  for (const override of [
    { title: " " },
    { author: 42 },
    { note: "a".repeat(801) },
    { priority: "unknown" },
  ]) {
    const res = await send("POST", "", { ...sample, ...override });
    assert.equal(res.status, 400);
    assert.equal(typeof (await res.json()).error, "string");
  }
  assert.equal(await fixture.collection.countDocuments(), before);
});
test("returns distinct errors for invalid IDs, missing records, routes and malformed JSON", async () => {
  const claim = { status: "Claimed", owner: "Sam" };
  assert.equal((await send("PATCH", "/invalid", claim)).status, 400);
  assert.equal((await send("PATCH", "/" + new ObjectId(), claim)).status, 404);
  assert.equal((await send("GET", "/missing")).status, 404);
  const res = await fetch(fixture.url + "/api/handoffs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{",
  });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, "Invalid JSON.");
});
