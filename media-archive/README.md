# Retired media (not served by the website)

Originals that the client asked to take off the website are kept here, outside `public/`, so nothing is lost and
the file can be restored from git history or from here if the decision is reversed.

| File | Retired | Why | Replacement used where it appeared |
| --- | --- | --- | --- |
| `hc26-stairs.jpg` | 2026-12-07 (CH-061) | Client request: the red-carpet staircase photo must not appear anywhere on the website | `hc26-street-view.jpg` |

To restore a file: move it back to `public/images/`, remove its entry from `src/cms/retiredImages.ts`, and put it back
where it was used.
