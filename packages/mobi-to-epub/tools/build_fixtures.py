"""Builds the MOBI fixtures of the test suite with Calibre.

Usage: build_fixtures.py <ebook-convert> <fixtures directory>

Writes a small EPUB, then converts it with Calibre's `ebook-convert` into each
fixture. The EPUB holds what the reader has to handle: several chapters, a
nested table of contents, accented and non-Latin text long enough to span
several text records, a link between chapters, inline images and a cover.
"""
import os
import struct
import subprocess
import sys
import tempfile
import zipfile
import zlib

EBOOK_CONVERT, OUT_DIR = sys.argv[1], sys.argv[2]


def png(width, height, rgb):
    """A PNG of one colour, written with the standard library only."""
    def chunk(kind, data):
        return (struct.pack(">I", len(data)) + kind + data
                + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF))

    row = b"\x00" + bytes(rgb) * width
    return (b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(row * height, 9))
            + chunk(b"IEND", b""))


def xhtml(title, body):
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="fr">
<head><title>{title}</title></head>
<body>
{body}
</body>
</html>
"""


# Long enough for the chapter to cross text records (4096 bytes each), so a
# multibyte character falls on a record boundary.
PARAGRAPH = ("Éloïse traversa la forêt enneigée, où les sapins murmuraient "
             "des histoires anciennes à qui voulait bien les écouter. ")
LONG_TEXT = "\n".join(f"<p>{PARAGRAPH * 3}— nº {index}.</p>" for index in range(40))

CHAPTERS = [
    ("chapter1.xhtml", "Chapitre un", f"""<h1>Chapitre un</h1>
<p>Le voyage commence. Voir <a href="chapter3.xhtml#arrivee">l’arrivée</a>.</p>
<p><img src="images/red.png" alt="Un carré rouge"/></p>
{LONG_TEXT}"""),
    ("chapter2.xhtml", "Chapitre deux", """<h1>Chapitre deux</h1>
<p>Une halte au village.</p>
<h2 id="marche">Le marché</h2>
<ul><li>Pommes</li><li>Fromage</li></ul>
<blockquote><p>« Rien ne presse », dit-elle.</p></blockquote>
<p><img src="images/blue.png" alt="Un carré bleu"/></p>"""),
    ("chapter3.xhtml", "Chapitre trois", """<h1>Chapitre trois</h1>
<p id="arrivee">L’arrivée au château, 12 € la nuit.</p>
<p>終わり</p>"""),
]

TOC = [
    ("chapter1.xhtml", "Chapitre un", []),
    ("chapter2.xhtml", "Chapitre deux", [("chapter2.xhtml#marche", "Le marché")]),
    ("chapter3.xhtml", "Chapitre trois", []),
]

IMAGES = {
    "images/cover.png": png(60, 90, (40, 90, 60)),
    "images/red.png": png(24, 16, (200, 30, 30)),
    "images/blue.png": png(16, 24, (30, 30, 200)),
}


def nav():
    def items(entries):
        return "".join(
            f'<li><a href="{href}">{label}</a>'
            + (f"<ol>{items(children)}</ol>" if children else "")
            + "</li>"
            for href, label, *rest in entries
            for children in [rest[0] if rest else []]
        )

    return f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>Table des matières</title></head>
<body><nav epub:type="toc"><ol>{items(TOC)}</ol></nav></body>
</html>
"""


OPF = f"""<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="uid">urn:uuid:5d8bbf4a-7b0e-4c55-9d0e-8f1c2b3a4d5e</dc:identifier>
<dc:title>Le voyage d’Éloïse</dc:title>
<dc:creator>Zoé Martin</dc:creator>
<dc:language>fr</dc:language>
<dc:publisher>Éditions prose</dc:publisher>
<dc:description>Un court livre pour tester la lecture des fichiers MOBI.</dc:description>
<dc:subject>Tests</dc:subject>
<dc:date>2026-12-21</dc:date>
<dc:rights>MIT</dc:rights>
<meta property="dcterms:modified">2026-12-21T00:00:00Z</meta>
<meta name="cover" content="cover"/>
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
{"".join(f'<item id="c{i}" href="{href}" media-type="application/xhtml+xml"/>' for i, (href, _, _) in enumerate(CHAPTERS))}
<item id="cover" href="images/cover.png" media-type="image/png" properties="cover-image"/>
<item id="red" href="images/red.png" media-type="image/png"/>
<item id="blue" href="images/blue.png" media-type="image/png"/>
</manifest>
<spine>
{"".join(f'<itemref idref="c{i}"/>' for i in range(len(CHAPTERS)))}
</spine>
</package>
"""


def write_epub(path):
    with zipfile.ZipFile(path, "w") as epub:
        epub.writestr(zipfile.ZipInfo("mimetype"), "application/epub+zip",
                      compress_type=zipfile.ZIP_STORED)
        epub.writestr("META-INF/container.xml", """<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
""")
        epub.writestr("OEBPS/content.opf", OPF)
        epub.writestr("OEBPS/nav.xhtml", nav())
        for href, title, body in CHAPTERS:
            epub.writestr(f"OEBPS/{href}", xhtml(title, body))
        for href, data in IMAGES.items():
            epub.writestr(f"OEBPS/{href}", data)


# Each fixture: its file name and the ebook-convert options that make it.
FIXTURES = [
    ("synthetic.mobi", ["--mobi-file-type", "old", "--mobi-keep-original-images"]),
    ("synthetic-uncompressed.mobi",
     ["--mobi-file-type", "old", "--mobi-keep-original-images", "--dont-compress"]),
    ("synthetic-combo.mobi", ["--mobi-file-type", "both", "--mobi-keep-original-images"]),
    ("synthetic.azw3", []),
]

with tempfile.TemporaryDirectory() as work:
    source = os.path.join(work, "synthetic.epub")
    write_epub(source)
    os.makedirs(OUT_DIR, exist_ok=True)
    for name, options in FIXTURES:
        subprocess.run(
            [EBOOK_CONVERT, source, os.path.join(OUT_DIR, name), *options],
            check=True, stdout=subprocess.DEVNULL,
            env={**os.environ, "QT_QPA_PLATFORM": "offscreen"},
        )
        print(name, os.path.getsize(os.path.join(OUT_DIR, name)), "bytes")
