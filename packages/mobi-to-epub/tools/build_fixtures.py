"""Builds the MOBI fixtures of the test suite with Calibre.

Usage: build_fixtures.py <ebook-convert> <fixtures directory>

Writes two small EPUBs, then converts them with Calibre's `ebook-convert` into
the fixtures. The first EPUB holds what the reader has to handle: several
chapters, a nested table of contents, accented and non-Latin text long enough
to span several text records, a link between chapters, inline images and a
cover. The second one holds what KF8 moves out of the documents: a stylesheet
that shows an image, and an inline SVG image. It also has a heading with a
non-ASCII id that the table of contents points to.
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


STYLES_CHAPTER = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="fr">
<head><title>Styles</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>
<h1>Styles</h1>
<div class="banner"></div>
<p>Un dessin :</p>
<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" viewBox="0 0 40 20"><rect width="40" height="20" fill="green"/></svg>
<h2 id="chapître">Suite</h2>
<p>Fin.</p>
</body>
</html>
"""

STYLES_OPF = """<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="uid">urn:uuid:0e7c4f52-2f43-4c1b-9a77-3f0f1f6d2b11</dc:identifier>
<dc:title>Styles</dc:title>
<dc:language>fr</dc:language>
<meta property="dcterms:modified">2026-12-21T00:00:00Z</meta>
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="c0" href="chapter.xhtml" media-type="application/xhtml+xml" properties="svg"/>
<item id="css" href="style.css" media-type="text/css"/>
<item id="red" href="images/red.png" media-type="image/png"/>
</manifest>
<spine><itemref idref="c0"/></spine>
</package>
"""

STYLES_NAV = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>Table des matières</title></head>
<body><nav epub:type="toc"><ol><li><a href="chapter.xhtml">Styles</a></li><li><a href="chapter.xhtml#chapître">Suite</a></li></ol></nav></body>
</html>
"""


def write_epub(path, files):
    """Writes an EPUB whose package document is `OEBPS/content.opf`."""
    with zipfile.ZipFile(path, "w") as epub:
        epub.writestr(zipfile.ZipInfo("mimetype"), "application/epub+zip",
                      compress_type=zipfile.ZIP_STORED)
        epub.writestr("META-INF/container.xml", """<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
""")
        for href, data in files.items():
            epub.writestr(f"OEBPS/{href}", data)


SOURCES = {
    "synthetic.epub": {
        "content.opf": OPF,
        "nav.xhtml": nav(),
        **{href: xhtml(title, body) for href, title, body in CHAPTERS},
        **IMAGES,
    },
    "styles.epub": {
        "content.opf": STYLES_OPF,
        "nav.xhtml": STYLES_NAV,
        "chapter.xhtml": STYLES_CHAPTER,
        "style.css": ".banner { background-image: url(images/red.png); height: 16px; }\n",
        "images/red.png": IMAGES["images/red.png"],
    },
}

# Each fixture: its file name, its source EPUB and the ebook-convert options
# that make it.
FIXTURES = [
    ("synthetic.mobi", "synthetic.epub",
     ["--mobi-file-type", "old", "--mobi-keep-original-images"]),
    ("synthetic-uncompressed.mobi", "synthetic.epub",
     ["--mobi-file-type", "old", "--mobi-keep-original-images", "--dont-compress"]),
    ("synthetic-combo.mobi", "synthetic.epub",
     ["--mobi-file-type", "both", "--mobi-keep-original-images"]),
    ("synthetic.azw3", "synthetic.epub", []),
    ("styles.azw3", "styles.epub", ["--dont-compress", "--no-inline-toc"]),
]

with tempfile.TemporaryDirectory() as work:
    for source_name, files in SOURCES.items():
        write_epub(os.path.join(work, source_name), files)
    os.makedirs(OUT_DIR, exist_ok=True)
    for name, source_name, options in FIXTURES:
        subprocess.run(
            [EBOOK_CONVERT, os.path.join(work, source_name),
             os.path.join(OUT_DIR, name), *options],
            check=True, stdout=subprocess.DEVNULL,
            env={**os.environ, "QT_QPA_PLATFORM": "offscreen"},
        )
        print(name, os.path.getsize(os.path.join(OUT_DIR, name)), "bytes")
