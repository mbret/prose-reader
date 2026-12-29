---
title: "reader.links$"
description: "An observable of the mouse events fired on links in the book's documents, to intercept clicks such as those on links to external websites."
sidebar:
  label: "links$"
---

```typescript
Observable<MouseEvent>
```

Emits a click on a link in the book, so you can [handle external links](/learn/links).
The stream completes when the reader is destroyed.
