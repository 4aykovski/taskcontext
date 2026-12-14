[English](README.md) · [Русский](README.ru.md)

# TaskContext

A task context tracker for [Obsidian](https://obsidian.md). Each task is a Markdown note in your vault: the goal (focus), the chain of steps you have taken, a plan, notes, links and open questions. After a break you open the task and see where you stopped and what to do next.

**Status: in development.** There are no releases yet and the plugin is not in the Community directory. The plan and the progress live in the [roadmap issue](https://github.com/4aykovski/taskcontext/issues/1).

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

Tasks are collected in a summary grid with filters by category and tags, found through a command line and connected on the graph.

## Where the data lives

Tasks are plain Markdown files in your vault, marked with the `taskcontext: task` property. The plugin owns its own properties and sections and leaves everything else in the note untouched. Relations between tasks are ordinary `[[wikilinks]]` in properties, so Obsidian's graph and backlinks see them as well. You can read and edit the files without the plugin.

Decisions are recorded as ADRs in [`docs/adr`](docs/adr).

## License

[MIT](LICENSE)
