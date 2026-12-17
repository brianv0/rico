# Images: new screenshots for the dashboard page (pictures that changed)

A fake PR for trying how [Rico](https://ricorico.dev) shows **pictures** that changed. Never meant to merge.

`docs/dashboard.md` and the pictures beside it change in every way a picture can: a new file at the same address, a new address, a picture that is a link where both change, a link that changes around the same picture, a renamed file, and a picture taken out of a paragraph.

## What to look at in Rico

The page shows each picture as it is now. One this PR changed has an outline and a badge; click it (or tap, or press Enter) to compare.

- **Revenue chart**: the same address, `img/revenue.png`, but the file was redrawn (Q3 revised, Q4 added). Badge *Changed*. Try the four ways to compare: *2-up*, *Swipe*, *Onion skin*, and *Difference*, which shows the pixels that changed in magenta.
- **Request flow**: a new address, `flow-v1.png` to `flow-v2.png`. The box shows both pictures and the address with only `1` → `2` marked. The paragraph is drawn once, not twice.
- **Build status**: a badge that is a link, and both changed. The box shows the picture, then where the link goes now. A ⌘/Ctrl-click still follows the link.
- **Team logo**: the same picture, but the link around it goes somewhere new. Badge *Link changed*.
- **Architecture**: the file was renamed (`architecture-draft.png` to `architecture.png`). Badge *Moved*; *Difference* says no pixel differs.
- **Old menu**: a paragraph that lost its picture is drawn twice (old above new), so the picture that went is still seen.
- **Mascot** and **Revenue, live** did not change in the text. The mascot has no mark; the live revenue picture is the redrawn chart again, inside a link that did not change, so its box says where it links.
- The **reading view** (the open book in the file header) shows the page with no marks.
