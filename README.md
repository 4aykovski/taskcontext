[English](README.md) · [Русский](README.ru.md)

# TaskContext

A task context tracker for [Obsidian](https://obsidian.md). Each task is a Markdown note in your vault: the goal (focus), the chain of steps you have taken, a plan, notes, links and open questions. After a break you open the task and see where you stopped and what to do next.

**Status: `1.0.0` — a release for manual installation; the plugin is submitted to the Obsidian Community directory (until it appears there, install it from the [Releases](https://github.com/4aykovski/taskcontext/releases) page).** The plan and the progress live in the [roadmap issue](https://github.com/4aykovski/taskcontext/issues/1).

## The idea

- A step counts as done only when the next one is named. Finishing a step and naming its successor is one action, so an active task always has an open step.
- The journal only grows: completed steps are never edited or deleted. The last advance can be undone for 5 seconds.
- One task answers three questions: why it exists (focus), what has been done (steps) and what is still unclear (open questions).

## What a task holds

| Part      | What it is                                                          |
| --------- | ------------------------------------------------------------------- |
| Focus     | The goal: what you want to achieve and how you will know it is done |
| Steps     | The chain of completed steps and the current one                    |
| Plan      | A separate editable list of what lies ahead                         |
| Notes     | A dated feed of observations, ideas and pitfalls                    |
| Links     | External links                                                      |
| Questions | Open questions, marked resolved once answered                       |
| Relations | Links to other tasks: epic, blocked by, related                     |

Tasks are collected in a summary grid with filters by category and tags, found with Obsidian's quick switcher and search, and connected on the graph.

## How it differs from similar plugins

[Tasks](https://github.com/obsidian-tasks-group/obsidian-tasks) keeps tasks as checklist lines inside your notes, with due dates, recurring tasks, done dates and query blocks that collect them from across the vault.

[TaskNotes](https://github.com/callumalpass/tasknotes) also keeps each task in a separate Markdown note: its status, dates and other properties are stored in YAML frontmatter, and its task list, Kanban, calendar and agenda views are Obsidian Bases views. Among its features are recurring tasks, time tracking and a Pomodoro timer.

[Kanban](https://github.com/community-archive/obsidian-kanban) creates Kanban boards backed by Markdown files.

TaskContext keeps a task as a note of a fixed structure that the plugin owns: the goal (focus), the chain of steps, a plan, notes, links, open questions and `[[wikilink]]` relations in properties. A step counts as done only when the next one is named. Apart from an optional deadline, there are no dates, recurring schedules or time tracking — TaskContext is built for a different class of tasks.

## Where the data lives

Tasks are plain Markdown files in your vault, marked with the `taskcontext: task` property. The plugin owns its own properties and sections and leaves everything else in the note untouched. Relations between tasks are ordinary `[[wikilinks]]` in properties, so Obsidian's graph and backlinks see them as well. You can read and edit the files without the plugin.

On the native graph, status groups are graph groups with a property search like `["status":active]` (values `active`, `completed`, `archived`); edge direction shows once you enable "Arrows" in the graph settings. The plugin does not touch the graph depth or any other part of its look.

Decisions are recorded as ADRs in [`docs/adr`](docs/adr).

## Install from a release

Requires Obsidian 1.15.1 or newer on desktop, with community plugins enabled.

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/4aykovski/taskcontext/releases/latest).
2. Put them into `<vault>/.obsidian/plugins/taskcontext/`.
3. Enable TaskContext in Obsidian (Settings → Community plugins).

## Development

Prerequisites: [bun](https://bun.sh) 1.3.14 (the version CI pins) and [Obsidian](https://obsidian.md) 1.15.1 or newer for live checks.

```bash
bun install
```

### Development cycle

1. `bun run build` — type-checks the code and builds it into `dist/`.
2. Copy `main.js`, `manifest.json` and `styles.css` from `dist/` into `<vault>/.obsidian/plugins/taskcontext/`.
3. Enable TaskContext in Obsidian (Settings → Community plugins); if it is already enabled, disable and enable it again or restart the app.
4. Check the developer console for errors and warnings.

### Build

`bun run build` runs `vue-tsc -b && vite build`: first the type check, then the Vite library build. `dist/` gets `main.js` (CommonJS; `obsidian`, Electron, Node built-ins and the CodeMirror packages stay external), `styles.css` (Tailwind v4 without preflight, scoped to the plugin's root container) and `manifest.json` copied from the repository root.

### Tests

`bun run test` runs the `*.test.ts` files that live next to the sources (`bun test`).

### Lint

`bun run lint` runs eslint, which also formats CSS, HTML and Markdown via prettier. `bun run lint:fix` applies the automatic fixes.

### Release

1. In one PR, bump `version` in `manifest.json` and `package.json`, put `"<version>": "<minAppVersion>"` into `versions.json`, write the `CHANGELOG.md` entry and update the status line in both READMEs — it names the current version. The release consistency test in `bun run test` fails when the version files drift apart.
2. After the PR merges, push an annotated tag on the merge commit. The tag equals the manifest `version` verbatim — `X.Y.Z` without a `v` prefix; that is the tag the Obsidian directory looks for.
3. The release workflow builds the plugin and publishes a GitHub Release with `dist/main.js`, `dist/manifest.json` and `dist/styles.css` attached and `CHANGELOG.md` as the release body; it fails before the build when the tag does not match the manifest version.

## License

[MIT](LICENSE)
