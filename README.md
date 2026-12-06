# Innodata AI Hackathon – Track 1: Coding Task Factory

Dynamic local web workbench and static-compatible submission site for the **Innodata AI Hackathon – Track 1: Coding Task Factory**.

Works in two modes with zero external npm dependencies:
1. **Live Dynamic Server Mode (`node server.js`)**: Persistent local read/write storage (`data/project.json`, `data/tasks.json`), live Git repo inspection & Track 1 repo cloning, Harbor `0.25.x` package export (`tasks/<id>/`), real-time SSE updates, live `check_data.js` gate checks, Harbor `nop`/`oracle` execution & log streaming, log upload/viewer, mutation & manual-fix tracking, and optional `scrypt` passcode authentication.
2. **Static / GitHub Pages / `file://` Mode**: Opens cleanly with zero console errors, supports client-side filtering, editing (`localStorage`), and JSON import/export.

## Directory Structure

```text
.
├── server.js             # Zero-dependency Node.js backend API + static server
├── index.html            # Semantic HTML + modals + synced offline snapshot
├── styles.css            # Light-mode responsive CSS (max-width 1100px)
├── app.js                # Frontend workbench, SSE client, and static fallback
├── data/
│   ├── project.json      # Persistent project, repo, pipeline, mutation, technical config
│   └── tasks.json        # Persistent task variants and Harbor validation results
├── evidence/
│   └── logs/             # Saved Harbor nop/oracle logs (plus README.md)
├── scripts/
│   └── check_data.js     # CLI + shared validator for base_commit, rewards, and sync
├── .gitignore            # Excludes data/.auth.json, repos/, tasks/
└── README.md
```

## Quick Start (Dynamic Real-Life Mode)

Requires Node.js (v18+; verified on v26.8.2). Optional for full container execution: `git`, `docker`, and `harbor==0.25.*`.

```bash
cd "/Users/jeetpitale/Track1 H2S"
node server.js
```

Then open `http://127.0.0.1:3000` in your browser.

### Optional: Custom Host / Port
```bash
PORT=4000 node server.js
```
*(By default, `server.js` binds to `127.0.0.1` so local filesystem & command endpoints are never exposed on external network interfaces.)*

### Optional: Passcode Authentication
Click **Set Passcode** in the top workbench bar to protect all mutating APIs (`PUT`/`POST`/`DELETE`) and CLI runners with a `scrypt`-hashed passcode (stored in `data/.auth.json`, excluded from Git) and `HttpOnly; SameSite=Strict` session cookies.

## Using the Workbench in Real Life

1. **Configure Project & Pin Git Commit**:
   - Click **Configure Project & Repo** (or **Pin from Git**).
   - Either enter a local clone path and click **Inspect Local Repo & Read Commit**, or select one of the 3 allowed Track 1 repos (`pallets/click`, `colinhacks/zod`, `open-source-parsers/jsoncpp`) and click **Clone Selected Repo**.
   - Fill in team details, license, pipeline steps, and technical declarations, then click **Save Project Configuration**.
2. **Edit, Export & Test Task Variants**:
   - Click any task card to inspect or switch to the **Edit, Export & Run** tab.
   - Update `instruction.md`, `task.toml`, behaviour notes, and test counts.
   - Click **Export Harbor Package (`tasks/<id>/`)** to materialize `instruction.md`, `task.toml`, `environment/Dockerfile`, `solution/solve.sh`, `tests/fail_to_pass.json`, `tests/pass_to_pass.json`, and `tests/test.sh` on disk.
   - Click **Run harbor nop** or **Run harbor oracle** (requires `harbor==0.25.*` and a running Docker daemon) — or use **Env & Validator → Attach / Upload Real Harbor Log** to attach log files from external runs.
3. **Run Data & Gate Validation**:
   - Click **Run Data Validator** (inline or inside **Env & Validator**) or run via CLI:
     ```bash
     node scripts/check_data.js
     ```

## Static Preview & GitHub Pages Deployment

When you are ready to publish the static judge showcase:
1. Run `node scripts/check_data.js --sync-offline` so `index.html`'s `file://` fallback matches `data/*.json` and all validation gates pass.
2. Push `index.html`, `styles.css`, `app.js`, `data/`, `evidence/`, `scripts/`, and `README.md` to GitHub (`.gitignore` automatically excludes `data/.auth.json`, `repos/`, and `tasks/`).
3. Enable **GitHub Pages → Deploy from a branch (`main`, `/ (root)`)**.
