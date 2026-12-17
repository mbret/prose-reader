---
title: "Shared"
description: "@prose-reader/shared holds the types and helpers that several prose packages share, such as the Manifest a reader opens. Install it when another package names it as a peer dependency."
sidebar:
  label: "About"
---

`@prose-reader/shared` holds the types and helpers that several prose packages
share: the `Manifest` that the [streamer](/learn/streamer) generates and a
reader opens, and helpers for media types, URIs, XML ids and logging.

## Installation

<!-- npm-readme: @prose-reader/shared install -->
```bash
npm install @prose-reader/shared
```

You rarely install it for itself. Install it when another prose package names
it as a peer dependency: the installation command of that package lists it.
Your app then holds the one copy that those packages share.

## Usage

Import the types of the data that goes from one package to another from it,
such as the manifest:

<!-- npm-readme: @prose-reader/shared usage -->
```typescript
import type { Manifest } from "@prose-reader/shared"

const manifest: Manifest = await streamer
  .fetchManifest()
  .then((response) => response.json())
```
