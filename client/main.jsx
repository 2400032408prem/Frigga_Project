import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const statuses = ["Open", "Claimed", "Resolved"];
async function request(path = "", method = "GET", data) {
  const response = await fetch("/api/handoffs" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function EntryForm({ item, onSave, onCancel }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      if (item) data.status = item.status === "Open" ? "Claimed" : "Resolved";
      onSave(
        await request(
          item ? "/" + item._id : "",
          item ? "PATCH" : "POST",
          data,
        ),
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const heading = !item
    ? "New handoff"
    : item.status === "Open"
      ? "Claim handoff"
      : "Resolve handoff";
  return (
    <form className="editor" onSubmit={submit}>
      <h2>{heading}</h2>
      {!item ? (
        <>
          <label>
            Title
            <input autoFocus name="title" maxLength="100" required />
          </label>
          <label>
            Next step
            <textarea name="note" maxLength="800" required />
          </label>
          <div className="row">
            <label>
              Reported by
              <input name="author" maxLength="60" required />
            </label>
            <label>
              Priority
              <select name="priority">
                <option>Routine</option>
                <option>Urgent</option>
              </select>
            </label>
          </div>
        </>
      ) : item.status === "Open" ? (
        <label>
          Your name
          <input autoFocus name="owner" maxLength="60" required />
        </label>
      ) : (
        <label>
          Resolution
          <textarea autoFocus name="resolution" maxLength="800" required />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button disabled={busy}>{busy ? "Saving…" : "Save handoff"}</button>
        <button
          type="button"
          className="quiet"
          disabled={busy}
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

function Card({ item, editing, editorOpen, edit, save, cancel }) {
  return (
    <article>
      <div className="pills">
        <span className={"pill " + item.status}>{item.status}</span>
        <span className={"priority " + item.priority}>{item.priority}</span>
      </div>
      <h3>{item.title}</h3>
      <p className="note">{item.note}</p>
      {item.resolution && (
        <p className="result">
          <strong>Resolution</strong> {item.resolution}
        </p>
      )}
      <footer>
        <span>
          From <b>{item.author}</b>
          {item.owner && (
            <>
              {" "}
              · Claimed by <b>{item.owner}</b>
            </>
          )}{" "}
          ·{" "}
          {new Date(item.createdAt).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
          })}
        </span>
        {item.status !== "Resolved" && !editing && (
          <button className="quiet" disabled={editorOpen} onClick={edit}>
            {item.status === "Open" ? "Claim" : "Resolve"}{" "}
            <span aria-hidden="true">↗</span>
          </button>
        )}
      </footer>
      {editing && <EntryForm item={item} onSave={save} onCancel={cancel} />}
    </article>
  );
}

function Board() {
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("All");
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function refresh() {
    setLoading(true);
    setError("");
    try {
      setItems(await request());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  function save(item) {
    setItems((previous) =>
      previous.some((x) => x._id === item._id)
        ? previous.map((x) => (x._id === item._id ? item : x))
        : [item, ...previous],
    );
    setFilter("All");
    setEditing(null);
    setNotice(`Saved “${item.title}” as ${item.status.toLowerCase()}.`);
  }
  const visible = items.filter(
    (item) => filter === "All" || item.status === filter,
  );
  return (
    <>
      <header>
        <div className="wrap brand">
          <i aria-hidden="true">↗</i>Relay <small>Shift operations</small>
        </div>
      </header>
      <main className="wrap">
        <div className="intro">
          <div>
            <h1>Shift handoffs</h1>
            <p>Leave the next shift a clear owner and a next step.</p>
          </div>
          <button
            disabled={loading || editing !== null}
            onClick={() => {
              setNotice("");
              setEditing("new");
            }}
          >
            ＋ New handoff
          </button>
        </div>
        {editing === "new" && (
          <EntryForm onSave={save} onCancel={() => setEditing(null)} />
        )}
        <div className="summary">
          {statuses.map((s) => (
            <div key={s}>
              <span className={"dot " + s} />
              <span>{s}</span>
              <strong>
                {loading ? "–" : items.filter((x) => x.status === s).length}
              </strong>
            </div>
          ))}
        </div>
        <div className="tools">
          <nav aria-label="Filter handoffs">
            {["All", ...statuses].map((s) => (
              <button
                key={s}
                aria-pressed={s === filter}
                onClick={() => {
                  setFilter(s);
                  setEditing(null);
                }}
                disabled={editing !== null}
              >
                {s}
              </button>
            ))}
          </nav>
          <button
            className="quiet"
            disabled={loading || editing !== null}
            onClick={refresh}
          >
            ↻ Refresh
          </button>
        </div>
        <div role="status">{notice}</div>
        {error && <p role="alert">{error} Use Refresh to retry.</p>}
        {loading ? (
          <p>Loading handoffs…</p>
        ) : !error && !visible.length ? (
          <div className="empty">
            <h2>
              {filter === "All"
                ? "Your board is clear"
                : `No ${filter.toLowerCase()} handoffs`}
            </h2>
            <p>
              {filter === "All"
                ? "Create a handoff to leave instructions for the next shift."
                : "Choose All to see the rest of the board."}
            </p>
          </div>
        ) : (
          visible.map((item) => (
            <Card
              key={item._id}
              item={item}
              editing={editing === item._id}
              editorOpen={editing !== null}
              edit={() => {
                setNotice("");
                setEditing(item._id);
              }}
              save={save}
              cancel={() => setEditing(null)}
            />
          ))
        )}
      </main>
    </>
  );
}

createRoot(document.getElementById("root")).render(<Board />);
