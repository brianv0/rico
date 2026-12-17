# Limits on what Rico opens

Numbers that bound how much Rico asks GitHub for and draws at once, where each is set, why it is that number, and what to check
when changing it. Most borrow GitHub's own limits, so a page in Rico is never much heavier than GitHub would draw.

## Reading documents the change leaves alone

| Limit | Value | Where | Why |
|-------|-------|-------|-----|
| Documents listed in *Unchanged documents* | 5,000 | `TREE_MAX`, `src/github.js` | A sidebar longer than that is not read, only filtered. The list is sorted shallowest first before it is cut, so the root's readme and the like survive in a huge repository. When cut, the list says so; a document left off still opens from a link. |
| A chapter: documents | 25 | `CHAPTER.files`, `public/lib.js` | GitHub draws at most 25 renderable files in one diff. |
| A chapter: bytes in all | 10 MB | `CHAPTER.bytes` | Chosen (not GitHub's): about 25 documents of 400 KB. |
| A chapter: one document | 2 MB | `CHAPTER.fileBytes` | GitHub renders a preview only for files "generally less than 2 MB". A bigger one is passed over by a chapter (counted in "N more did not fit") and opens from the list by itself. |
| Open unchanged documents before folding | 10 MB | `CHAPTER.bytes` again, in `foldForRoom` (`public/app.js`) | Opening a chapter folds the largest other unchanged documents first until what is open fits. Never the change's own cards, nor one with a comment being written or not yet sent. Folded, not closed. |

Sizes are the files' bytes as GitHub's tree gives them (`/api/tree` returns `sizes`), not what they cost to draw: a 1 MB notebook full
of pictures is heavier on the page than 1 MB of prose. A document opened from a link before the list was asked for is measured by
its text once loaded.

Only the documents the reader opened to read beside the change count. The change's own files are never counted or folded: the
review is the point, and a folded changed file is one a reviewer can miss.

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

- The chapter's three numbers are one object, `CHAPTER` in `public/lib.js`; the page reads it each time, and the status line quotes
  it, so the message follows a change. `window.__rico.chapter` is the same object, for tests and for trying a value in the console.
- Tests that pin them: `test/lib.test.js` (`chapterPlan`: passes its own limits, so it does not move with `CHAPTER`),
  `test/server.test.js` (`/api/tree`: sizes, shallowest first), `e2e/anchors.mjs` (a chapter; folding, with a small
  `window.__rico.chapter.bytes`, put back after).
- Ideas not done: a setting for the budget; measuring a notebook or HTML page by what it draws rather than its bytes; ordering a
  chapter by the repository's own contents (`SUMMARY.md`, `mkdocs.yml`'s `nav`, Docsify's `_sidebar.md`) read as data, never run;
  reopening a chapter on reload (the address names only its readme; it would cost one more request at load time).
