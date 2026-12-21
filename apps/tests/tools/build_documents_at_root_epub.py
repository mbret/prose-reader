"""Builds documents-at-root.epub, the EPUB tests/navigation/toc/toc.spec.ts
opens: three chapters, "Chapter 1" to "Chapter 3", and the navigation
document, all at the root of the archive with the package document. A table
of contents entry and a link of the first chapter go to "Chapter 3".

A book opened without a base url gives its resources hrefs under
https://book.invalid/. Under file://, the name of a document at the root of
the archive would be read as the host of its url, which Firefox drops, and
every document would share one url.

The output is the same on every run: each entry of the archive carries the
same date.

    python3 -I build_documents_at_root_epub.py <prose-reader>/apps/tests/public/epubs
"""

import os
import sys
import zipfile

CHAPTER_TITLES = ["Chapter 1", "Chapter 2", "Chapter 3"]

CONTAINER = """<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
"""


def chapter_file_name(index):
    return f"chapter-{index + 1}.xhtml"


def build_package_document():
    items = "\n".join(
        f'    <item id="chapter-{index + 1}" href="{chapter_file_name(index)}" media-type="application/xhtml+xml"/>'
        for index in range(len(CHAPTER_TITLES))
    )
    itemrefs = "\n".join(
        f'    <itemref idref="chapter-{index + 1}"/>'
        for index in range(len(CHAPTER_TITLES))
    )

    return f"""<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="book-id">urn:uuid:5b0f3c1e-9a43-4f7e-8d55-0c4e2a7d6f10</dc:identifier>
    <dc:title>Documents at the root</dc:title>
    <dc:language>en</dc:language>
    <meta property="dcterms:modified">2026-01-01T00:00:00Z</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
{items}
  </manifest>
  <spine>
{itemrefs}
  </spine>
</package>
"""


def build_navigation_document():
    entries = "\n".join(
        f'        <li><a href="{chapter_file_name(index)}">{title}</a></li>'
        for index, title in enumerate(CHAPTER_TITLES)
    )

    return f"""<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en">
  <head>
    <title>Contents</title>
  </head>
  <body>
    <nav epub:type="toc">
      <ol>
{entries}
      </ol>
    </nav>
  </body>
</html>
"""


def build_chapter(index, title):
    link = (
        f'\n    <p><a href="{chapter_file_name(len(CHAPTER_TITLES) - 1)}">Go to the last chapter</a></p>'
        if index == 0
        else ""
    )

    return f"""<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
  <head>
    <title>{title}</title>
  </head>
  <body>
    <h1>{title}</h1>{link}
  </body>
</html>
"""


def write_entry(archive, name, content, compress_type):
    entry = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
    entry.compress_type = compress_type
    archive.writestr(entry, content)


def main():
    output_directory = sys.argv[1]
    output_path = os.path.join(output_directory, "documents-at-root.epub")

    with zipfile.ZipFile(output_path, "w") as archive:
        # The mimetype comes first, uncompressed, as EPUB requires.
        write_entry(archive, "mimetype", "application/epub+zip", zipfile.ZIP_STORED)
        write_entry(
            archive, "META-INF/container.xml", CONTAINER, zipfile.ZIP_DEFLATED
        )
        write_entry(
            archive, "content.opf", build_package_document(), zipfile.ZIP_DEFLATED
        )
        write_entry(
            archive, "nav.xhtml", build_navigation_document(), zipfile.ZIP_DEFLATED
        )
        for index, title in enumerate(CHAPTER_TITLES):
            write_entry(
                archive,
                chapter_file_name(index),
                build_chapter(index, title),
                zipfile.ZIP_DEFLATED,
            )

    print(output_path)


main()
