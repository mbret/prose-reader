"""Builds scanned-page.pdf, the PDF tests/pdf/scannedPage.spec.ts opens: one
page laid out as OCR software writes a scan. The page draws its text first,
"Text under the scan", then the scan over the whole page. The scan is a
bilevel JBIG2 image, white with a black square in its middle, so it hides the
text, and pdf.js can draw it only with the decoders it loads from `wasmUrl`.

The JBIG2 stream holds one generic region coded with MMR, which is CCITT
group 4: Pillow writes that coding and no JBIG2 encoder is needed.

The output is the same on every run: the file carries no generated ID.

    python3 -m venv /tmp/pillow && /tmp/pillow/bin/pip install pillow
    /tmp/pillow/bin/python -I build_scanned_page_pdf.py <prose-reader>/apps/tests/public/epubs
"""

import io
import os
import struct
import sys

from PIL import Image, ImageDraw

PAGE_WIDTH = 300
PAGE_HEIGHT = 400
SCAN_WIDTH = 600
SCAN_HEIGHT = 800
# The black square of the scan, in scan pixels: the middle half of each side.
SQUARE = (150, 200, 450, 600)


def build_mmr_bitmap():
    """The scan coded as CCITT group 4, black pixels as 1, as JBIG2 reads
    them. Pillow codes the pixels of value 0 as white runs, so the square is
    drawn with 1 on a page of 0."""
    scan = Image.new("1", (SCAN_WIDTH, SCAN_HEIGHT), 0)
    ImageDraw.Draw(scan).rectangle(SQUARE, fill=1)

    tiff = io.BytesIO()
    scan.save(tiff, format="TIFF", compression="group4")
    tiff.seek(0)

    tags = Image.open(tiff).tag_v2
    (offset,) = tags[273]
    (length,) = tags[279]

    return tiff.getvalue()[offset : offset + length]


def jbig2_segment(number, segment_type, data):
    # flags with a one byte page association, no referred-to segment, page 1
    return struct.pack(">IBBBI", number, segment_type, 0, 1, len(data)) + data


def build_jbig2_stream():
    """An embedded JBIG2 stream, as PDF holds one: a page and an immediate
    generic region coded with MMR. PDF leaves out the file header and the end
    of page and end of file segments."""
    page_information = struct.pack(
        ">IIIIBH", SCAN_WIDTH, SCAN_HEIGHT, 0, 0, 0x01, 0
    )
    region_information = struct.pack(">IIIIB", SCAN_WIDTH, SCAN_HEIGHT, 0, 0, 0)
    generic_region_flags = bytes([0x01])

    return jbig2_segment(0, 48, page_information) + jbig2_segment(
        1, 38, region_information + generic_region_flags + build_mmr_bitmap()
    )


def pdf_stream(dictionary, data):
    return (
        dictionary[:-2].encode()
        + f"/Length {len(data)}>>\nstream\n".encode()
        + data
        + b"\nendstream"
    )


def build(output_path):
    content = (
        b"BT /F1 20 Tf 40 340 Td (Text under the scan) Tj ET\n"
        + f"q {PAGE_WIDTH} 0 0 {PAGE_HEIGHT} 0 0 cm /Scan Do Q".encode()
    )
    objects = [
        b"<</Type/Catalog/Pages 2 0 R>>",
        b"<</Type/Pages/Kids[3 0 R]/Count 1>>",
        (
            f"<</Type/Page/Parent 2 0 R/MediaBox[0 0 {PAGE_WIDTH} {PAGE_HEIGHT}]"
            "/Resources<</Font<</F1 5 0 R>>/XObject<</Scan 6 0 R>>>>"
            "/Contents 4 0 R>>"
        ).encode(),
        pdf_stream("<<>>", content),
        b"<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
        pdf_stream(
            f"<</Type/XObject/Subtype/Image/Width {SCAN_WIDTH}"
            f"/Height {SCAN_HEIGHT}/ColorSpace/DeviceGray/BitsPerComponent 1"
            "/Filter/JBIG2Decode>>",
            build_jbig2_stream(),
        ),
    ]

    pdf = bytearray(b"%PDF-1.5\n")
    offsets = []

    for number, body in enumerate(objects, start=1):
        offsets.append(len(pdf))
        pdf += f"{number} 0 obj\n".encode() + body + b"\nendobj\n"

    xref_offset = len(pdf)
    pdf += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()

    for offset in offsets:
        pdf += f"{offset:010d} 00000 n \n".encode()

    pdf += (
        f"trailer\n<</Size {len(objects) + 1}/Root 1 0 R>>\n"
        f"startxref\n{xref_offset}\n%%EOF\n"
    ).encode()

    with open(output_path, "wb") as output:
        output.write(pdf)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(f"usage: {sys.argv[0]} <fixtures directory>")

    build(os.path.join(sys.argv[1], "scanned-page.pdf"))
