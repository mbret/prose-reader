# Fixture books

Every fixture here comes from one of two small EPUBs that
`tools/build_fixtures.py` writes with the Python standard library. The script
converts them with Calibre's `ebook-convert` into the fixtures. The synthetic
EPUB has three French chapters, a nested table of contents, text long enough
to span several text records, a link from chapter 1 to an anchor in chapter 3,
inline images and a cover. The styles EPUB has one chapter with a stylesheet
that shows an image, and an inline SVG image.

| Fixture | `ebook-convert` options | What it covers |
| --- | --- | --- |
| `synthetic.mobi` | `--mobi-file-type old --mobi-keep-original-images` | MOBI 7 with PalmDOC compression, trailing entries, a flat NCX, EXTH metadata, a cover and image records |
| `synthetic-uncompressed.mobi` | the same, with `--dont-compress` | The same book with no compression: the parts must be identical |
| `synthetic-combo.mobi` | `--mobi-file-type both --mobi-keep-original-images` | A combo file: a MOBI 7 edition, then a KF8 edition after the EXTH 121 boundary, with the images of the MOBI 7 edition |
| `synthetic.azw3` | none | A KF8-only file: skeletons and fragments, `kindle:` links, the nested KF8 NCX |
| `styles.azw3` | `--dont-compress --no-inline-toc` (from the styles EPUB) | KF8 flows: a stylesheet with a `kindle:embed` image, and an SVG image in a flow. A non-ASCII id in the table of contents. No compression, so that a test can change its text in place |

All fixtures are built in this repository and are MIT, like the package.
The browser suite reads a copy of `synthetic.mobi`, in
`apps/tests/public/epubs`.

The expected values in the tests (text length, record numbers, NCX offsets,
the hash of the decompressed text) come from Calibre's dump of each file:
`calibre-debug --inspect-mobi <file>`.

Some cases have no Calibre fixture, because Calibre cannot write them. The
tests build them in code:

- HUFF/CDIC compression: `src/tests/huffCdic.ts` builds the tables by hand.
  Calibre writes PalmDOC only.
- Small MOBI 7 books: `src/tests/buildMobi.ts` writes a book in
  windows-1252, a book compressed with HUFF/CDIC, and a book with images of
  each type.
- Index tables with wide masks or broken structures:
  `src/tests/buildIndexTable.ts`.
- KF8 fonts: `src/kf8/fontRecords.test.ts` builds FONT records, compressed
  and obfuscated as Kindle writes them. A font in a Calibre fixture would
  bring the font's own license.

## Regenerate the fixtures

Run the script with the `ebook-convert` of a Calibre install:

```sh
python3 tools/build_fixtures.py /opt/calibre/ebook-convert src/fixtures
```

The script writes every fixture. To add one, copy only the new file, so that
the expected values of the other fixtures stay true.

Calibre writes a random UID and the current time in each file, so the output
is not identical from one run to the next. After you regenerate a fixture,
update the expected values in the tests from Calibre's dump, and copy
`synthetic.mobi` to `apps/tests/public/epubs`.
