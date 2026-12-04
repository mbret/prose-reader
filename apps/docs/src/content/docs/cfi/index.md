---
title: "EPUB CFI"
description: "Examples and API reference for @prose-reader/cfi: resolve EPUB CFIs to DOM nodes or ranges, generate them from a node or position, and compare them."
sidebar:
  label: "About"
---

Prose provides a TypeScript library for working with EPUB Canonical Fragment Identifiers (CFI). This library provides utilities for parsing, resolving, generating, comparing, and serializing CFIs according to the EPUB CFI 1.1 specification.

## Installation

```bash
npm install @prose-reader/cfi
```

## Usage

### Parse

Parse a CFI string into a structured object.

```typescript
import { parse } from '@prose-reader/cfi'

// Parse a simple CFI
const parsed = parse('epubcfi(/6/4[chap01ref]!/4[body01]/10[para05]/2/1:3)')

// Parse a range CFI
const rangeParsed = parse('epubcfi(/6/4[chap01ref]!/4[body01]/10[para05],/2/1:1,/3:4)')
// {
//   parent: [[{ index: 6 }, { index: 4, id: 'chap01ref' }], [{ index: 4, id: 'body01' }, { index: 10, id: 'para05' }]],
//   start: [[{ index: 2 }, { index: 1, offset: 1 }]],
//   end: [[{ index: 3, offset: 4 }]],
// }

// Parse a range whose start and end are offsets of its parent path
const textRangeParsed = parse('epubcfi(/6/4[chap01ref]!/4[body01]/10[para05]/1,:100,:150)')
// { parent: [...], start: { offset: 100 }, end: { offset: 150 } }
```

### Resolve

Resolve a CFI to a DOM node or range.

```typescript
import { resolve } from '@prose-reader/cfi'

// Resolve to a node
const result = resolve('epubcfi(/6/4[chap01ref]!/4[body01]/10[para05])', document)

// Resolve to a range
const rangeResult = resolve('epubcfi(/6/4[chap01ref]!/4[body01]/10[para05],/2/1:1,/3:4)', document)
```

### Generate

Generate a CFI from a DOM node or position.

```typescript
import { generate } from '@prose-reader/cfi'

// Generate from a node
const cfi = generate(node)

// Generate with options
const cfiWithOptions = generate(node, {
  includeTextAssertions: true,
  textAssertionLength: 20,
  includeSideBias: 'before',
  spatialOffset: [50, 50],
  extensions: {
    'vnd.example.param': 'value'
  }
})

// Generate from a position in a text node
const positionCfi = generate({ node: textNode, offset: 5 })

// Generate from a time and a place in a video
const videoCfi = generate({ node: videoElement, temporal: 30, spatial: [25, 75] })

// Generate a range
const rangeCfi = generate({
  start: { node: startNode, offset: 0 },
  end: { node: endNode, offset: 10 }
})
```

### Compare

Compare two CFIs according to the EPUB CFI specification sorting rules.

```typescript
import { compare } from '@prose-reader/cfi'

// Compare two CFIs
const result = compare(
  'epubcfi(/6/4[chap01ref]!/4[body01]/10[para05])',
  'epubcfi(/6/4[chap01ref]!/4[body01]/10[para06])'
)
// Returns -1 if first CFI is before second, 0 if equal, 1 if after

// A range comes before a point it starts before
compare(
  'epubcfi(/6/4[chap01ref]!/4[body01]/10[para05]/1,:100,:150)',
  'epubcfi(/6/4[chap01ref]!/4[body01]/10[para05]/1:120)'
)
// -1
```

### Collapse

Get the point a range CFI starts at, or the point it ends at.

```typescript
import { collapse, compare } from '@prose-reader/cfi'

const range = 'epubcfi(/6/4[chap01ref]!/4[body01]/10[para05]/1,:100,:150)'

collapse(range)
// 'epubcfi(/6/4[chap01ref]!/4[body01]/10[para05]/1:100)'

collapse(range, { to: 'end' })
// 'epubcfi(/6/4[chap01ref]!/4[body01]/10[para05]/1:150)'
```

To know whether a range starts before or after a position, such as to find the range a position falls in, compare the points:

```typescript
const position = 'epubcfi(/6/4[chap01ref]!/4[body01]/10[para05]/1:120)'

// -1: the range starts before the position
compare(collapse(range), collapse(position))
```

### Serialize

Convert a parsed CFI back to a string.

```typescript
import { parse, serialize } from '@prose-reader/cfi'

// Parse and then serialize
const parsed = parse('epubcfi(/6/4[chap01ref]!/4[body01]/10[para05])')
const cfiString = serialize(parsed)
```

## API Reference

### Parse

```typescript
function parse(cfi: string): ParsedCfi
```

Parses a CFI string into a structured object. The parsed CFI is a point or a range:

```typescript
type ParsedCfi = CfiPart[][] | CfiRange

interface CfiOffset {
  offset?: number // the character offset, `:`
  temporal?: number // `~`
  spatial?: number[] // `@`
  text?: string[] // the values of the text assertion, split at each comma that is not escaped
  side?: string // the side bias, `;s=`
  extensions?: Record<string, string>
}

interface CfiPart extends CfiOffset {
  index: number // the index of the step, `/`
  id?: string // the ID assertion
}

type CfiSubpath = CfiPart[][] | CfiOffset

interface CfiRange {
  parent: CfiPart[][]
  start: CfiSubpath
  end: CfiSubpath
}
```

A point is its paths, split at each indirection (`!`). Each path is its steps, and the last step holds the offset that ends the path.

A range has a parent path, then a start subpath and an end subpath. The point it starts at is the parent path followed by the start subpath, and the point it ends at is the parent path followed by the end subpath (EPUB CFI 3.4). [`collapse`](#collapse-1) gives these points. A subpath is relative to the parent path, in one of two forms:

* A subpath with steps is a list of paths. `,/2/1:1` is `[[{ index: 2 }, { index: 1, offset: 1 }]]`. Its first path continues the last path of the parent, so a subpath that starts with an indirection, `,!/4/1:0`, starts with an empty path. An empty subpath is `[[]]`.
* A subpath that is only an offset is a `CfiOffset`. `,:100` is `{ offset: 100 }`, and it ends the last step of the parent path. [`generate`](#generate-1) writes this form for a range whose start and end are in one node.

[`serialize`](#serialize-1) writes each form back as it was written.

A string that is only partly a CFI is not one, so every character has to be read as part of it. `parse` throws for a character that can't be, such as text after the closing parenthesis, for an `epubcfi(` or an assertion never closed, for a step or an offset without its number, and for a range without one start and one end. Whitespace around the CFI is ignored. It doesn't check that the parts come in an order the specification allows.

### Resolve

```typescript
function resolve(
  cfi: string | ParsedCfi,
  document: Document,
  options?: ResolveOptions
): ResolveResult
```

Resolves a CFI to a DOM node or range. A range CFI resolves to a DOM range from the point it starts at to the point it ends at. Options include:

* `throwOnError`: Whether to throw an error if the CFI cannot be resolved
* `asRange`: Whether to return a range instead of a single node

The result holds `node`, a DOM range when `isRange` is `true`, and `offset`, the offset of the point in that node. In a text node, `offset` counts the characters before the point in that node. For a range CFI, `offset` is the offset in the node the range starts at. The rest of the CFI, such as its temporal offset or its side bias, is in the last step of the parsed point: `collapse(parse(cfi)).at(-1)?.at(-1)`.

### Generate

```typescript
function generate(
  position: Node | CfiPosition | { start: CfiPosition; end: CfiPosition },
  options?: GenerateOptions
): string
```

Generates a CFI from a DOM node or position. Options include:

* `includeTextAssertions`: Whether to include text assertions
* `textAssertionLength`: Maximum length of text to use for assertions
* `includeSideBias`: Whether to include a side bias assertion
* `spatialOffset`: Spatial coordinates for image/video content
* `extensions`: Extension parameters to include

A path ends at one offset (EPUB CFI 2.2). A position in a text node, or with an `offset`, gets a character offset, and no temporal or spatial offset. In a text node, the character offset counts from the start of the chunk of character data the node is in, so a position without an `offset` gets the place the node starts at.

### Compare

```typescript
function compare(a: ParsedCfi | string, b: ParsedCfi | string): number
```

Compares two CFIs according to the EPUB CFI specification sorting rules. Returns:

* -1 if first CFI is before second
* 0 if CFIs are equal
* 1 if first CFI is after second

A range is compared by the point it starts at, then by the point it ends at (EPUB CFI 3.4). A point is its own start and end. A range whose start and end are offsets of its parent path is equal to the same range written with paths, such as `epubcfi(/6/4!/4/2/1,:100,:150)` and `epubcfi(/6/4!/4/2,/1:100,/1:150)`.

### Collapse

```typescript
function collapse(cfi: string, options?: { to?: "start" | "end" }): string
function collapse(cfi: ParsedCfi, options?: { to?: "start" | "end" }): CfiPart[][]
```

Gives the point a range CFI starts at, or the point it ends at with `to: "end"`: the parent path followed by the start or end subpath. A CFI that is not a range is a point already, and comes back as it is.

Given the text of a CFI, it gives the text of the point, as [`serialize`](#serialize-1) writes it, with the `epubcfi()` around it when the CFI has one. Given a parsed CFI, it gives the parsed point.

It reads no document. It throws what [`parse`](#parse-1) throws, and for a start or end that is only an offset when the parent path ends at no step, such as `epubcfi(/6/4!,:1,:2)`.

### Serialize

```typescript
function serialize(parsed: ParsedCfi): string
```

Converts a parsed CFI back to a string representation.
