# Fixture books

Every fixture here comes from one small EPUB that `tools/build_fixtures.py`
writes with the Python standard library. The script converts that EPUB with
Calibre's `ebook-convert` into each fixture. The EPUB has three French
chapters, a nested table of contents, text long enough to span several text
records, a link from chapter 1 to an anchor in chapter 3, inline images and a
cover.

| Fixture | `ebook-convert` options | What it covers |
| --- | --- | --- |
| `synthetic.mobi` | `--mobi-file-type old --mobi-keep-original-images` | MOBI 7 with PalmDOC compression, trailing entries, a flat NCX, EXTH metadata, a cover and image records |
| `synthetic-uncompressed.mobi` | the same, with `--dont-compress` | The same book with no compression: the parts must be identical |
| `synthetic-combo.mobi` | `--mobi-file-type both --mobi-keep-original-images` | A combo file: a MOBI 7 edition, then a KF8 edition after the EXTH 121 boundary |
| `synthetic.azw3` | none | A KF8-only file: the nested KF8 NCX, and the `unsupported-format` error |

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

## Regenerate the fixtures

Run the script with the `ebook-convert` of a Calibre install:

```sh
python3 tools/build_fixtures.py /opt/calibre/ebook-convert src/fixtures
```

Calibre writes a random UID and the current time in each file, so the output
is not identical from one run to the next. After you regenerate a fixture,
update the expected values in the tests from Calibre's dump, and copy
`synthetic.mobi` to `apps/tests/public/epubs`.
