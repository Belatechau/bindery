# Bindery

A web app for writing a book chapter by chapter, with Claude as a helper.

- **Build the world**: Claude interviews you one question at a time and saves what you decide to the story bible.
- **Story bible**: characters, places, groups, world rules, objects and history. Claude reads it before it writes or checks anything.
- **Outline**: one plan per chapter, by hand or suggested.
- **Write**: draft, continue, rewrite a selection, or ask questions about the chapter.
- **Check**: finds contradictions with the story bible, other chapters and the chapter itself.
- **Record**: after a chapter, notes what happened and who changed. You confirm it before it is saved.
- **Export**: Word, EPUB, Markdown, and a full backup file.

## How consistency works

Every fact remembers which chapter it came from. When Claude works on chapter 5 it sees the world as it stood at the end of chapter 4, plus the plans for what comes later, so an injury from chapter 7 can't leak backwards. The logic is in `context()` in `docs/ai.js`.

## Connecting Claude

There are two ways, chosen under **Connect Claude**:

- **Claude Code on this computer** (Windows). Sign in to [Claude Code](https://claude.com/claude-code), then open `Start Bindery.cmd` and leave its window open. Requests use your own Claude plan and count towards its limits. No API key.
- **Anthropic API key.** Works on any device. Billed separately from a Claude plan.

The helper behind the first option (`helper/helper.ps1`) listens only on this computer and answers only the Bindery site. It runs Claude Code with no tools, so Claude can write text but can't read files or run anything. If you host your own copy, change `$site` at the top of that file.

## Your books

Books are stored in the browser (IndexedDB), so save backups from **Book details**. The page's security policy lets it send data only to `api.anthropic.com` and the local helper. Other GitHub Pages sites on the same `github.io` account share browser storage with this one, so only publish code you trust there.

The default model is Claude Opus 5.6, which requires 30-day data retention on Anthropic's side. Claude Sonnet 5.6 is available in settings.

## Files

The site is `docs/`, plain HTML, CSS and JavaScript with no build step. `docs/vendor/` holds the Anthropic SDK 1.25.0 with its dependencies, and JSZip 3.10.1.

To run it locally on Windows: `powershell -ExecutionPolicy Bypass -File test\serve.ps1`, then open `http://localhost:8123/docs/`. The tests are at `/test/test.html` (fake network), `/test/live.html` (real API, fake key) and `/test/local.html?t=prose` (real helper and Claude Code; uses a little of your plan).
