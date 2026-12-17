---
title: "reader.hotkeys"
description: "Listen for the keys pressed in your page and in every loaded spine item with reader.hotkeys.keyDown$, for the shortcuts of your app."
sidebar:
  label: ".hotkeys"
---

The reference for `reader.hotkeys`. [Keyboard](/learn/accessibility#keyboard)
explains which keys turn the page, and how the `pageTurnKeys` setting changes
them.

Every reader `createReader` returns has it. `@prose-reader/core` exports its
type, `HotkeysEnhancerOutput`, and the type of its setting,
`EnhancerHotkeysInputSettings`.

## `.keyDown$`

```typescript
Observable<KeyboardEvent>
```

The `keydown` events of the document the reader is mounted in and of the
document of each loaded spine item. A key pressed in a spine item does not
reach your document, so listen here for the shortcuts of your app.

It leaves out the keys pressed in an element that takes keyboard input: an
`input`, a `textarea`, a `select`, or an editable element. It keeps the keys
pressed with Alt, Ctrl, Meta or Shift, and the repeats of a key held down: read
them on the event. A key that turned the page arrives with its default
prevented.

```typescript
reader.hotkeys.keyDown$.subscribe((event) => {
  if (event.key === "t" && !event.repeat) openTableOfContents()
})
```

It completes when the reader is destroyed.
