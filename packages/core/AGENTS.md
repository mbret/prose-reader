# @prose-reader/core

## Manifest lifecycle

The manifest is `reader.book.manifest`. There is no partial or incremental manifest update: a different manifest means a different book, and it replaces the previous one completely.

When state depends on the manifest (e.g. a track list derived from spine items), derive it from the whole manifest. Do not diff two manifests or try to reconcile their items. When the book changes, a full reset of that state is the correct response.

## Tests

The vitest suite runs in happy-dom, or jsdom where a file asks for it. That is
enough to drive a real reader through its in-between states —
`src/pagination/settlement.test.ts` mounts one with the real renderer and
watches results settle — but nothing in it can lay content out. Behaviour that
depends on layout is verified by the browser suite in `apps/tests`, and a core
change in that area is not covered until it has a spec there. The root
`AGENTS.md`, Testing, says which layer a change belongs to.
