# Limits on what Rico opens

Numbers that bound how much Rico asks GitHub for and draws at once, where each is set, why it is that number, and what to check
when changing it. Most borrow GitHub's own limits, so a page in Rico is never much heavier than GitHub would draw.

## Reading a repository's documents

| Limit | Value | Where | Why |
|-------|-------|-------|-----|
| Documents listed (*Unchanged documents* in a review; a book's sidebar and folder pages) | 5,000 | `TREE_MAX`, `src/github.js` | A sidebar longer than that is not read, only filtered. The list is sorted shallowest first before it is cut, so the root's readme and the like survive in a huge repository. When cut, the list says so; a document left off still opens from a link. |
| *Read all* (a folder of a branch's book, on one page): documents | 25 | `CHAPTER.files`, `public/lib.js` | GitHub draws at most 25 renderable files in one diff. |
| *Read all*: bytes in all | 10 MB | `CHAPTER.bytes` | Chosen (not GitHub's): about 25 documents of 400 KB. |
| *Read all*: one document | 2 MB | `CHAPTER.fileBytes` | GitHub renders a preview only for files "generally less than 2 MB". A bigger one is passed over (the folder's header says how many are shown) and opens on its own page. |

Sizes are the files' bytes as GitHub's tree gives them (`/api/tree` returns `sizes`), not what they cost to draw: a 1 MB notebook full
of pictures is heavier on the page than 1 MB of prose.

A book shows one page at a time (a folder, a folder read whole, or a file), so nothing else needs to be folded to make room: going
to another page replaces what is drawn, and Back returns. In a review, documents the change leaves alone open one at a time, by the
reader's choice, so they are not budgeted.

## GitHub's limits these follow

From the source of GitHub's *Repository limits* page
([github/docs](https://raw.githubusercontent.com/github/docs/main/content/repositories/creating-and-managing-repositories/repository-limits.md),
read 2026-12-17; docs.github.com is the same page):

- *Text limits*: "GitHub always attempts to render these previews if the files are small (generally less than 2 MB), but more
  complex files may time out and either fall back to plain text or not be displayed at all."
- *Diff limits*: a pull request's total diff 20,000 lines or 1 MB; one file's diff 20,000 lines or 500 KB (400 lines and 20 KB
  loaded at first); at most 300 files in a diff; at most 25 renderable files (images, PDFs, GeoJSON) in a diff.

These have moved before: older GitHub Enterprise versions of the page said text over 1 MB was shown as plain text, later 5 MB was
only available raw. Check the page again before relying on a number.

From GitHub's REST description
([github/rest-api-description](https://raw.githubusercontent.com/github/rest-api-description/main/descriptions/api.github.com/api.github.com.yaml),
*Get a tree*): "The limit for the `tree` array is 100,000 entries with a maximum size of 7 MB when using the `recursive`
parameter." Past that GitHub sets `truncated`, which `/api/tree` passes on.

## Other limits nearby

| Limit | Value | Where |
|-------|-------|-------|
| Files loaded when a page opens (the rest load as they come near) | 8 (16 in a review flow) | `EAGER`, `public/app.js` (`loadPr`) |
| Entries of a directory listing (a review flow's unchanged neighbours) | 300 | `apiDir`, `src/github.js` |

## Changing them

- The three *Read all* numbers are one object, `CHAPTER` in `public/lib.js`; the page reads it each time, and the folder's header
  quotes it, so the message follows a change. `window.__rico.chapter` is the same object, for trying a value in the console.
- Tests that pin them: `test/lib.test.js` (`folderPlan`: passes its own limits, so it does not move with `CHAPTER`),
  `test/server.test.js` (`/api/tree`: sizes, shallowest first), `e2e/commit.mjs` (a folder read whole).
- Ideas not done: a setting for the budget; measuring a notebook or HTML page by what it draws rather than its bytes; ordering a
  folder read whole by the repository's own contents (`SUMMARY.md`, `mkdocs.yml`'s `nav`, Docsify's `_sidebar.md`) read as data,
  never run; a "next page" for a folder too big for one.
