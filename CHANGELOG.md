# Changelog

All notable changes to TaskContext are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.1]

### Fixed

- The Obsidian Community directory scanner rejected the release with one source code error: a textarea height was written directly to `element.style`. The height is now set through Obsidian's `setCssProps`; the behavior is unchanged — the height is measured with the explicit height removed, the `rows` minimum always applies, and above it the field follows its content.

## [1.0.0]

### Changed

- This release exists to submit TaskContext to the Obsidian Community directory. No features were added: compared to `0.1.0`, only the description and the release infrastructure change.
- The README describes how TaskContext differs from similar plugins, and its status line names this version; `manifest.json` now carries `authorUrl`.
- Release tags drop the `v` prefix, and the release workflow checks the tag against the manifest `version` before building (#25); the actions in both workflows are updated to their current versions.

## [0.1.0]

### Added

- Tasks are Markdown notes in your vault. A task holds the goal (focus), the chain of steps, a plan, a dated feed of notes, external links and open questions.
- A step counts as done only when the next one is named: finishing a step and naming its successor is one action, so an active task always has an open step. The journal only grows — completed steps are never edited or deleted — and the last advance can be undone for 5 seconds.
- The task page shows a task on one screen: focus, steps, plan, notes, links, open questions and relations. Complete and reopen the task, archive and unarchive it, advance a step, undo the last advance and edit the open step.
- The summary collects tasks into a grid of cards with filters by category and tags, counters by status and sorting by update time or deadline. A dialog creates a new task in the folder chosen in the settings.
- A task file opens in the TaskContext view from the file explorer, the quick switcher, links from other notes and search results. "As markdown" is remembered per tab.
- Relations connect tasks as epic, blocked by and related, each with an optional short explanation. The relations panel lists both directions of every link; links are ordinary `[[wikilinks]]` in note properties, so Obsidian's graph and backlinks see them too.
- "Show on graph" opens the task on Obsidian's native local graph, and the "Summary | Graph" switch in the summary header opens the global graph; task status groups work as graph groups with a property search.
- The interface follows the vault theme, light or dark, and speaks the language of Obsidian: Russian for a Russian app, English otherwise.
- Commands run as Obsidian commands: "Open summary", "Open as task", "New task", "Show on graph" and "Open relations graph".

### Known limitations

- Desktop only; Obsidian 1.15.1 or newer is required.
- Task titles reject characters that break links and file names (`#`, `[`, `]`, `^`, `|`); relation explanations reject brackets and line breaks.
- Commands come without default hotkeys — assign them in Obsidian's settings.
- The interface language is taken from Obsidian; changing Obsidian's language applies after a restart.
- The contrast of muted text and field borders depends on the vault theme.
- Opening tasks in the plugin view and the graph integration rely on undocumented Obsidian internals and need re-checking when Obsidian updates.
- A task file that does not match the expected format is shown as broken and is never overwritten — fix it by hand.

### Install

Install the plugin from a release: download the three files from the [Releases](https://github.com/4aykovski/taskcontext/releases) page as described in ["Install from a release"](https://github.com/4aykovski/taskcontext/blob/v0.1.0/README.md#install-from-a-release) in the README.

[1.0.1]: https://github.com/4aykovski/taskcontext/releases/tag/1.0.1

[1.0.0]: https://github.com/4aykovski/taskcontext/releases/tag/1.0.0

[0.1.0]: https://github.com/4aykovski/taskcontext/releases/tag/v0.1.0
