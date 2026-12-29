---
title: "EPUB CFI"
description: "Examples and API reference for @prose-reader/cfi: resolve EPUB CFIs to DOM nodes or ranges, generate them from a node or position, and compare them."
sidebar:
  label: "About"
---

Prose provides a TypeScript library for working with EPUB Canonical Fragment Identifiers (CFI). This library provides utilities for parsing, resolving, generating, comparing, and serializing CFIs according to the EPUB CFI 1.1 specification.

## Installation

<!-- npm-readme: @prose-reader/cfi install -->
```bash
npm install @prose-reader/cfi
```

## Usage

### Parse

Parse a CFI string into a structured object.

```typescript
import { parse } from '@prose-reader/cfi'

// Parse a point
const parsed = parse('epubcfi(/6/4[chap01ref]!/4[body01]/10[para05]/2/1:3)')
// {
//   steps: [[{ index: 6 }, { index: 4, id: 'chap01ref' }], [{ index: 4, id: 'body01' }, { index: 10, id: 'para05' }, { index: 2 }, { index: 1 }]],
//   offset: { character: 3 },
// }

// Parse a range CFI
const rangeParsed = parse('epubcfi(/6/4[chap01ref]!/4[body01]/10[para05],/2/1:1,/3:4)')
// {
//   parent: [[{ index: 6 }, { index: 4, id: 'chap01ref' }], [{ index: 4, id: 'body01' }, { index: 10, id: 'para05' }]],
//   start: { steps: [[{ index: 2 }, { index: 1 }]], offset: { character: 1 } },
//   end: { steps: [[{ index: 3 }]], offset: { character: 4 } },
// }

// Parse a range whose start and end are offsets of its parent path
const textRangeParsed = parse('epubcfi(/6/4[chap01ref]!/4[body01]/10[para05]/1,:100,:150)')
// {
//   parent: [...],
//   start: { steps: [[]], offset: { character: 100 } },
//   end: { steps: [[]], offset: { character: 150 } },
// }
```

### Resolve

Resolve a CFI to a DOM node or range.

<!-- npm-readme: @prose-reader/cfi usage -->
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
  sideBias: 'before',
  extensions: {
    'vnd.example.param': ['value']
  }
})

// Generate from a position in a text node, with its text assertion
const assertedCfi = generate({ node: textNode, offset: 5 }, { includeTextAssertions: true })
// 'epubcfi(/4/2[para01]/1:5[Hello, worl])', for a text node that holds "Hello world"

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

Parses a CFI string into a structured object. The parsed CFI is a point, as its path, or a range:

```typescript
type ParsedCfi = CfiPath | CfiRange

interface CfiPath {
  steps: CfiStep[][] // the steps, split at each indirection (`!`)
  offset?: CfiOffset // the offset that ends the path
}

type CfiSideBias = "a" | "b" // after or before, `;s=`

type CfiExtensions = Record<string, [string, ...string[]]> // the values of each parameter, by its name

interface CfiStep {
  index: number // `/`
  id?: string // the ID assertion
  side?: CfiSideBias
  extensions?: CfiExtensions
}

type CfiOffset = (
  | { character: number } // `:`
  | { temporal: number; spatial?: [x: number, y: number] } // `~`, in seconds, then `@x:y`
  | { spatial: [x: number, y: number] } // `@x:y`
) & {
  text?: [before: string, after?: string] // the text assertion
  side?: CfiSideBias
  extensions?: CfiExtensions
}

interface CfiRange {
  parent: CfiStep[][]
  start: CfiPath
  end: CfiPath
}
```

A path is its steps, then the offset that ends it, if it has one (EPUB CFI 2.2). An assertion after a step is the ID assertion of that step. An assertion after an offset is its text assertion: the text before the point and the text after it, split at the comma that is not escaped. An ID assertion has one value, so `/4[a,b]` has the ID `a,b`, which [`serialize`](#serialize-1) writes `/4[a^,b]`. A parameter after the values of an assertion has a name and a list of values, also split at the comma that is not escaped: `[;vnd.example.param=a,b^,c]` is `{ "vnd.example.param": ["a", "b,c"] }`.

A range has a parent path, which has no offset, then a start path and an end path (EPUB CFI 3.4). The first steps of the start and end paths continue the last steps of the parent path:

* `,/2/1:1` is `{ steps: [[{ index: 2 }, { index: 1 }]], offset: { character: 1 } }`.
* `,:100` is only an offset of the last step of the parent path: `{ steps: [[]], offset: { character: 100 } }`. [`generate`](#generate-1) writes this form for a range whose start and end are in one node.
* `,!/4/1:0` starts with an indirection, so its first steps are empty: `{ steps: [[], [{ index: 4 }, { index: 1 }]], offset: { character: 0 } }`.

[`collapse`](#collapse-1) gives the point a range starts at and the point it ends at. [`serialize`](#serialize-1) keeps the form of a range: a start or an end that is only an offset stays an offset.

A string that is only partly a CFI is not one. Every character has to be part of the CFI, in the order of the grammar (EPUB CFI 2.2). In an ID or a text assertion, `parse` also reads a `[`, `(`, `)` or `=` that is not escaped, which the grammar does not allow. A path can also end at an indirection, such as `epubcfi(/6/4!)`, which points at the resource the indirection leads to. Whitespace around the CFI is ignored, inside or outside its `epubcfi()`. `parse` throws for:

* an empty CFI, or a character that can't be part of one, such as text after the closing parenthesis or a `^` outside an assertion
* an `epubcfi(` or an assertion that is not closed
* a step or an offset without its number, or a spatial offset without its two coordinates
* a spatial coordinate outside the range 0 to 100 (EPUB CFI 3.1.6)
* a path that doesn't start with a step, or an indirection without a step before it
* a step, an offset or an indirection after the offset that ends a path
* two assertions in a row, or an assertion without a step or an offset before it
* a parameter outside the brackets of an assertion
* a text assertion with more than two values
* a range without one start and one end, or whose parent path has an offset

`parse` ignores a parameter inside an assertion that does not parse, and reads the rest of the CFI (EPUB CFI 4). It ignores:

* a parameter without a name or an `=`, or with a space in its name
* a parameter with an empty value, such as `;vnd.a=` or `;vnd.a=b,`
* a parameter with a special character that is not escaped: a second `=`, a `,` in its name, or a `[`, `(` or `)`
* a side bias other than `a` or `b`

A parameter ends at the next `;` or `]` that is not escaped, so `:3[x;vnd.a=;vnd.b=2]` has the text `x` and the parameter `vnd.b`. [`serialize`](#serialize-1) never writes such a parameter: it escapes the special characters, and throws for the others.

### Resolve

```typescript
function resolve(
  cfi: string | ParsedCfi,
  document: Document,
  options?: ResolveOptions
): ResolveResult
```

Resolves a CFI to a DOM node or range. A range CFI resolves to a DOM range from the point it starts at to the point it ends at. A start or an end without an offset is its node itself: the range starts before that node, or ends after it. Options include:

* `throwOnError`: Whether to throw an error if the CFI cannot be resolved
* `asRange`: Whether to return a range instead of a single node

The result holds `node`, a DOM range when `isRange` is `true`, and `offset`, the offset of the point in that node, as in a DOM range. In a text node, `offset` counts the characters before the point in that node. In an element, `offset` is the index of the child the point is before. A point lands there at an empty chunk of character data, and at the end of a chunk that an element ends: a point between two nodes is at the start of the later one. Without an `offset`, the point is the node itself. A character offset on an element, such as in the alternate text of an `img` (EPUB CFI 3.1.4), gives the element without an `offset`. For a range CFI, `offset` is the offset in the node the range starts at. Read the rest of the CFI from the parsed point, `collapse(parse(cfi))`: a temporal or spatial offset is in its `offset`, and a side bias in its `offset` or in its last step.

### Generate

```typescript
function generate(
  position: Node | CfiPosition | { start: CfiPosition; end: CfiPosition },
  options?: GenerateOptions
): string
```

Generates a CFI from a DOM node or position. Options include:

* `includeTextAssertions`: Whether to write the text assertion of a position in a text node: the text of the node before the point, and the text after it, with each run of white space as one space (EPUB CFI 3.1.8)
* `textAssertionLength`: The most characters a text assertion holds, half of them before the point and the rest after it. 10 by default
* `sideBias`: The side bias of a point in a document, `before` or `after` the position (EPUB CFI 3.1.9). None by default. It is never in a range (EPUB CFI 3.4), at a spine item or its root element, or with a spatial offset
* `extensions`: Extension parameters, as `CfiExtensions`. No name is `s`, the side bias, or has a space, and each has values that are not empty. A point has them on its offset, or else on its last step. A range has them at its start and at its end, unless one of them is empty

The `offset` of a position is an offset as in a DOM range: in a text node, the number of characters before the position, and in an element, the index of the child the position is before. A path ends at one offset (EPUB CFI 2.2), so a position in a text node, or with an `offset`, gets a character offset, and no temporal or spatial offset. The character offset counts from the start of the chunk of character data the position is in, so a text node without an `offset` gets the place the node starts at.

A position between the children of an element is in the chunk of character data there (EPUB CFI 3.1.1). Its path ends at the step of that chunk, which can be empty, and the number of characters of the chunk before the position. With `includeTextAssertions`, its text assertion holds the text next to the position. An empty chunk gives no text assertion. Between two `<em>` elements, `{ node: paragraph, offset: 1 }` is `/3:0` below the paragraph. In `<html><head>…</head><body>…</body></html>`, a DOM range around the body element is `epubcfi(/6/4,!/3:0,!/5:0)`.

`generate` writes the CFI with [`serialize`](#serialize-1), so it escapes the same characters. A range from one position to another is the steps the two points share, as its parent path, then the rest of each point (EPUB CFI 3.4). The parent path ends at a step, so the start and the end can begin with an indirection: `epubcfi(/6/4,!/2/2/1:0,!/4/2/1:2)`. The end is not empty, unless the range ends at a child of the root element, without an offset or a spine index.

`generate` clamps finite spatial coordinates to the range 0 to 100. It throws in the following cases.

* a `spineIndex` that is not a non-negative integer, or whose itemref step is outside the safe integer range
* a negative time or a non-finite temporal or spatial offset
* a point that would have no step, such as the root element without a spine index
* a temporal or a spatial offset on the root element, where a CFI points at the resource and at no node
* an `offset` in an element that is not one of its child indexes, from 0 to its number of children
* an `offset` in a text node that is not from 0 to its number of characters
* a node outside the root element of its document, such as a detached node, which no path reaches
* a range without a spine index whose start and end share no element below the root element, or a range from one document to another

### Compare

```typescript
function compare(a: ParsedCfi | string, b: ParsedCfi | string): number
```

Compares two CFIs according to the EPUB CFI specification sorting rules. Returns:

* -1 if first CFI is before second
* 0 if CFIs are equal
* 1 if first CFI is after second

A range is compared by the point it starts at, then by the point it ends at (EPUB CFI 3.4). A point is its own start and end. A range whose start and end are offsets of its parent path is equal to the same range written with paths, such as `epubcfi(/6/4!/4/2/1,:100,:150)` and `epubcfi(/6/4!/4/2,/1:100,/1:150)`.

Given the text of a CFI, it throws what [`parse`](#parse-1) throws.

### Collapse

```typescript
function collapse(cfi: string, options?: { to?: "start" | "end" }): string
function collapse(cfi: ParsedCfi, options?: { to?: "start" | "end" }): CfiPath
```

Gives the point a range CFI starts at, or the point it ends at with `to: "end"`: the parent path followed by the start or end path. A CFI that is not a range is a point already, and comes back as it is.

Given the text of a CFI, it gives the text of the point, as [`serialize`](#serialize-1) writes it, with the `epubcfi()` around it when the CFI has one. Given a parsed CFI, it gives the parsed point.

It reads no document. Given the text of a CFI, it throws what [`parse`](#parse-1) throws.

### Serialize

```typescript
function serialize(parsed: ParsedCfi): string
```

Converts a parsed CFI back to a string representation. In an ID, a text assertion and a parameter, it escapes each of `[ ] ^ , ( ) ; =` with `^` (EPUB CFI 2.2). It throws for an extension parameter that [`parse`](#parse-1) would not read back, or that the grammar does not allow: a name that is empty, is `s` (the side bias) or has a space, no value, or an empty value. It throws for a side bias other than `a` or `b` too.

Numbers are written as decimals. For example, a temporal offset of `1e-7` seconds becomes `~0.0000001`. All numbers must be finite and non-negative. Steps and character offsets must be integers, and each spatial coordinate must be between 0 and 100 inclusive. `serialize` throws for values outside those limits.
