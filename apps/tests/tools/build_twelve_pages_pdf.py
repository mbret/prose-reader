"""Builds twelve-pages.pdf, the PDF tests/pdf/pages.spec.ts opens: twelve
pages, page N reading "Page N". Twelve, so that some come past the tenth:
`createArchiveFromPdf` names the record of a page by its index, and from the
eleventh page on the name of one ends the name of another (`10.pdf` ends
`0.pdf`).

Its outline, the table of contents tests/pdf/outline.spec.ts reads, has two
parts of two chapters each: "Part one" on page 1, with "Chapter 1" on page 1
and "Chapter 2" on page 4, and "Part two" on page 7, with "Chapter 3" on
page 7 and "Chapter 4" on page 11.

The output is the same on every run: the file carries no generated ID.

    python3 -m venv /tmp/mupdf && /tmp/mupdf/bin/pip install pymupdf
    /tmp/mupdf/bin/python -I build_twelve_pages_pdf.py <prose-reader>/apps/tests/public/epubs
"""

import os
import sys

import pymupdf

NUMBER_OF_PAGES = 12
# Level, title and page number of each outline entry, as PyMuPDF takes them.
OUTLINE = [
    [1, "Part one", 1],
    [2, "Chapter 1", 1],
    [2, "Chapter 2", 4],
    [1, "Part two", 7],
    [2, "Chapter 3", 7],
    [2, "Chapter 4", 11],
]
PAGE_WIDTH = 420
PAGE_HEIGHT = 595


def build(output_path):
    document = pymupdf.open()

    for page_number in range(1, NUMBER_OF_PAGES + 1):
        page = document.new_page(width=PAGE_WIDTH, height=PAGE_HEIGHT)
        page.insert_text((60, 300), f"Page {page_number}", fontsize=48)

    document.set_toc(OUTLINE)
    document.set_metadata({"title": "Twelve pages"})
    document.save(output_path, garbage=4, deflate=True, no_new_id=True)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(f"usage: {sys.argv[0]} <fixtures directory>")

    build(os.path.join(sys.argv[1], "twelve-pages.pdf"))
