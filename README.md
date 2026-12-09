# Relay

Relay is a shift-handoff board for a small operations team. An outgoing teammate records unfinished work and the next step. The incoming teammate claims it by name and records what fixed it. Each handoff keeps its original instructions, owner and resolution together.

![Relay board with open, claimed and resolved handoffs](docs/board.png)

## Try the workflow

1. Choose **New handoff**, enter the issue, next step and reporter, and choose Routine or Urgent.
2. On the new card, choose **Claim** and enter the incoming teammate’s name. The status counts update after the server saves the change.
3. Choose **Resolve** and record the outcome. Filter the board to **Resolved** to review completed work. **Refresh** retrieves changes made in another browser.

## Workflow screenshots

| Create a handoff | Claim a handoff |
| --- | --- |
| ![Completed new handoff form with the next step, reporter and priority](docs/create-handoff.png) | ![Claim form showing the validation message after a blank owner was submitted](docs/claim-validation.png) |

| Record the resolution | Review completed work on mobile |
| --- | --- |
| ![Claimed handoff with the backup verification result entered before saving](docs/resolve-handoff.png) | <img src="docs/resolved-mobile.png" width="260" alt="Mobile board filtered to Resolved after a refresh, showing the owner and saved outcome"> |

## Install and run

Use Node.js 22.13 or newer, npm, and a running MongoDB instance. Run the commands from the repository root.

```sh
npm ci
npm run build
npm start
```

Open **http://127.0.0.1:3000**. By default Relay connects to MongoDB at **mongodb://127.0.0.1:27017** and uses the **relay** database. To use an existing MongoDB deployment, copy `.env.example` to `.env` and set `MONGODB_URI`, `MONGODB_DB` and optionally `PORT`. Keep credentials in the ignored `.env` file. Rebuild after editing the frontend.

## Architecture

The React board in `client/main.jsx` owns the current filter, the active form and the loaded records. Both create and update forms use the same request helper. The board applies the document returned by the server after a successful write. On failure, the form retains the user's input and displays the error.

Express in `server/app.js` serves the built frontend and JSON API from one origin. `server/start.js` connects the official MongoDB driver, creates the board's sort index and passes the collection to the app. Each handoff is a single document. A claim matches both its ID and its current Open status in one atomic update, so two people claiming the same item cannot overwrite each other's names.

| Endpoint | Input | Result |
| --- | --- | --- |
| GET /api/handoffs | None | 200 and the newest handoffs first |
| POST /api/handoffs | title, note, author, priority | 201 and the new Open document |
| PATCH /api/handoffs/:id | status = Claimed, owner | 200 and the claimed document |
| PATCH /api/handoffs/:id | status = Resolved, resolution | 200 and the completed document |

The API trims text, checks type and length, validates priority and checks each state transition. Invalid input returns 400, a missing handoff returns 404, and a conflicting transition returns 409. Errors include an `error` message.

## Verification

```sh
npm test
npm run demo
```

Both commands start a real temporary MongoDB process on a random local port. The first run downloads the MongoDB binary to `.cache/mongodb` and needs internet access. Each run uses an isolated database and closes it on completion.

The API suite covers creation, listing, concurrent claims, resolution, persisted owner and timestamps, rejected writes, malformed JSON and missing resources. The browser demo uses Playwright and an installed Microsoft Edge browser. For installed Google Chrome, set `BROWSER_CHANNEL=chrome` in your shell. The demo creates three handoffs, claims and resolves work through React, reloads the page, filters the board, checks mobile width and writes `docs/board.png`.

## Scope and limitations

Relay is a local assessment application. The HTTP server listens on loopback. Names are self-reported, and anyone with board access can resolve a claimed handoff. The board loads the full collection and uses manual refresh. Resolved records are retained for review. Public multi-user deployment would require authentication, authorization and pagination.

## AI development experience

Codex assisted with implementation and test authoring. During review, Frigga’s **Code0 VS Code extension** ran a repository-aware chat using the Codex CLI provider. The review covered three tasks in a single read-only request.

| Development task | How Code0 helped | Independent verification and outcome |
| --- | --- | --- |
| Trace creation from the form to storage | Code0 followed `EntryForm` through the POST endpoint and identified the server-assigned Open state and returned ID. | The API test checked HTTP 201 and fetched the saved ID. The browser demo created handoffs through the form and reloaded the board to verify they were still visible. |
| Review simultaneous claims | Code0 identified the status condition on the MongoDB update and the 409 response for a competing claimant. | The integration test sent two claims concurrently, checked for one 200 and one 409, and read MongoDB directly to confirm that the saved owner matched the winner. |
| Find a missing UI regression test | Code0 pointed out that the browser suite did not check the other card's Claim button while an editor was open or after cancellation. | The browser demo now opens one of two handoffs, asserts that the other Claim button is disabled, cancels the edit and asserts that the button is enabled again. |
