# GitCraft — Interactive Git & GitHub Learning Game

<p align="left">
  <a href="./README.md">简体中文</a> | <strong>English</strong>
</p>

A 100% browser-based, zero-backend interactive game for mastering Git commands, Git internals, and GitHub collaboration workflows. Powered by a pure in-memory TypeScript Git engine (never shells out to your local `git` binary), GitCraft renders live Local & Remote GitHub SVG commit graphs (DAGs) alongside Working Directory, Staging Area, HEAD Snapshot, and Stash Stack views.

---

## Key Features

### 1. Pure In-Memory Mini Git Engine (`src/engine/`)
- **Core Fundamentals (Levels 1–5)**: `git init`, `status`, `add`, `commit` (including `-am`), `log`, `diff`, `branch`, `switch`, `checkout` (including detached HEAD), `merge` (fast-forward, 3-way merge, conflict markers, `--abort`), `rebase`, `remote`, `fetch`, `pull` (including `--rebase`), and `push` (including realistic non-fast-forward rejections).
- **Advanced History & Collaboration (Levels 6–12)**:
  - `git cherry-pick`: Copy individual commit patches onto `HEAD` without merging an entire branch.
  - `git reset --soft | --mixed | --hard`: Clearly visualize pointer, Staging Area (Index), and Working Directory reset boundaries.
  - `git revert`: Safely undo shared commits by generating inverse commits without rewriting public history.
  - `git stash [push | pop | apply | list | drop]`: Stash dirty working trees cleanly and restore them later.
  - `git reflog`: Track every `HEAD` movement and rescue orphaned commits via `HEAD@{n}`.
  - **Interactive Rebase Squash**: `git rebase -i <base>` opens a visual rebase planner (`pick` / `squash` / `fixup` / `drop`), alongside the CLI shortcut `git rebase --squash`.
  - **Simulated GitHub Pull Requests**: Visual PR modal + `gh pr create / list / merge` CLI supporting **Merge Commit**, **Squash and Merge**, and **Rebase and Merge** strategies.
- **Virtual Workspace Helpers**: `ls`, `cat`, `touch`, `echo "..." > file`, `edit`, `rm`, `resolve <file> --ours|--theirs|--both`, `help`, `hint`, `undo`, `reset`, `clear`.

### 2. Dual SVG Commit Graph & Three-Area Inspector
- Horizontally aligned **Local Repository DAG** and **Remote GitHub DAG** showing regular commits, 2-parent merge commits, dashed purple Rebase/Squash trace arrows, faded orphaned commits, attached `HEAD → branch` badges, and detached `HEAD` warnings. Click any commit node to inspect its full file tree snapshot.
- Real-time **Working Dir → Staging Area → HEAD Snapshot** + **Stash Stack** panel with built-in file editor and visual 3-way Conflict Resolver modal.

### 3. Lossless Bilingual Switch (EN / 中文) & Serverless Save Export/Import
- **Instant EN / 中文 Toggle**: Switch language anytime from the top bar (translates all 12 levels, UI panels, modals, cheatsheet, and new terminal feedback) **without losing your current repository state, command history, undo stack, or cleared levels**.
- **Offline Progress Backup & Restore (No Server Required)**:
  - Progress is automatically saved in browser `localStorage`.
  - Open **Save/Load** from the top bar (or Level Roadmap) to **download a `.json` save file** or **copy save JSON to clipboard** (optionally including your live mid-level repository snapshot).
  - Restore via `.json` file upload or pasted JSON with **Merge (safe, preserves existing progress)** or **Overwrite** mode—ideal for syncing progress across Desktop, iPad, and iPhone.

### 4. Responsive Layout for Desktop, iPad & iPhone
- **Desktop & iPad Landscape (≥ 1024px)**: Classic 12-column split IDE layout.
- **iPad Portrait (768px–1023px)**: Full-width top SVG DAG (with 1-tap toggle to Three-Area Inspector) paired with side-by-side Mission Card and Terminal on the bottom.
- **iPhone Mobile (< 768px)**: 3-tab bottom bar (`Terminal`, `DAG Graph`, `Areas & Stash`), safe-area insets (`100dvh`, `viewport-fit=cover`), touch keyboard assist strip (`↑`, `↓`, `Tab`, recommended commands), and `16px` mobile input sizing to prevent iOS Safari auto-zoom.

---

## 12-Level Campaign Roadmap

| Phase | Level | Topic | Core Commands & Concepts |
| :--- | :---: | :--- | :--- |
| **Phase 1: Core** | L1 | Init & First Commit | `git init` / `add` / `commit` / Three Areas |
| | L2 | Branching & Switching | `git branch` / `switch` / `checkout` / `HEAD` |
| | L3 | Merging & Conflict Resolution | `git merge` / 3-way merge / conflict markers |
| | L4 | Rebasing Commit History | `git rebase` / history rewrite / Fast-Forward |
| | L5 | Remotes, Pull & Push | `git remote add` / `origin/main` / `pull` / `push` |
| **Phase 2: Advanced** | L6 | Precision Cherry-Pick | `git cherry-pick` |
| | L7 | Time-Travel: Reset Modes | `git reset --soft` / `--hard` |
| | L8 | Safe Undo with Revert | `git revert` / shared branch push |
| | L9 | Temporary Stash Workflow | `git stash push` / `pop` / Stash Stack |
| | L10 | Rescue Lost Commits with Reflog | `git reflog` / `HEAD@{1}` recovery |
| | L11 | Interactive Rebase & Squash | `git rebase -i` / `squash` / `fixup` |
| | L12 | GitHub PR & 3 Merge Strategies | `Pull Request` / Merge Commit / Squash / Rebase |
| **Playground** | Sandbox | Free Sandbox Lab | Open-ended practice with full engine & remote |

---

## Quick Start

Requires **Node.js 20+** (Windows / macOS / Linux).

```bash
# Install dependencies
npm install

# Start development server
npm run dev
```

Open the URL printed in your terminal (default: `http://localhost:5173/git-learning-game/`).

## Testing & Production Build

```bash
# Run full unit test suite (Git engine, all 12 levels, i18n, and save file I/O)
npm test

# Type-check and build production bundle into dist/
npm run build
```

## GitHub Pages Auto-Deployment

[vite.config.ts](./vite.config.ts) is configured with `base: '/git-learning-game/'` and [.github/workflows/deploy.yml](./.github/workflows/deploy.yml) automates deployment:

1. Push your commits to the `main` branch on GitHub.
2. In your repository settings, navigate to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. Every push to `main` automatically runs `npm ci` → `npm test` → `npm run build` and deploys to GitHub Pages.
