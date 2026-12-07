#!/usr/bin/env python3
"""Read the Contents of the book from its PDF and write them as text (data/book_contents.yaml): the pages
that the Home story's book opens to.

    python3 scripts/story/book_contents.py ".../Horn_Connectomic_DBS.pdf"

The pages are the book's own, line for line: nothing is reworded or left out except the running head and the
page's own number, which the page template sets. A line of the Contents is recognised by its type: the size
and the font it is printed in say whether it is the heading, a line of the front matter, a part, a chapter,
its authors or a section; the number at the right edge is the page it points to. A title that runs over two
printed lines becomes one line. Check the result against the book after running this: the PDF sets an
umlaut as two characters, which FIXES puts together again.

Needs `pdftohtml` (Poppler: `brew install poppler`) and nothing else.
"""
import pathlib
import re
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET

OUT = pathlib.Path(__file__).resolve().parents[2] / "data" / "book_contents.yaml"
FIRST, LAST = 6, 13   # the PDF's pages that hold the Contents
NUMBERS = ["v", "vi", "vii", "viii", "ix", "x", "xi", "xii"]  # the numbers printed on them
RIGHT = 600           # px of the page as pdftohtml measures it: what begins right of this is a page number
FIXES = (("€u", "ü"), ("€a", "ä"), ("€o", "ö"), ("€U", "Ü"), ("€ u", "ü"), ("€ a", "ä"), ("€ o", "ö"))
HEAD = """# The Contents of the book "Connectomic Deep Brain Stimulation" (Academic Press, 2022), pages v to xii, line
# for line as printed: the pages that the Home story's book opens to (layouts/_partials/home-story.html).
# `kind`: title (the page's heading), front (front matter), part, chapter (`number`), authors, section;
# `at` is the page the line points to. Written by scripts/story/book_contents.py from the book's PDF: do not
# edit. If a line differs from the book, correct how that script reads it (FIXES), so the next run keeps it.
pages:"""


def printed_lines(page, fonts):
    """The lines of a page from top to bottom: where each begins, its font, its text and the number at its right."""
    for spec in page.iter("fontspec"):
        fonts[spec.get("id")] = (int(spec.get("size")), spec.get("family"))
    pieces = sorted((int(t.get("top")) + int(t.get("height")), int(t.get("left")), int(t.get("width")), t.get("font"), "".join(t.itertext()))
                    for t in page.iter("text"))
    lines = []
    for bottom, left, width, font, text in pieces:  # pieces that stand on one line
        for line in lines:
            if abs(line["bottom"] - bottom) <= 6:
                line["parts"].append((left, width, font, text))
                break
        else:
            lines.append(dict(bottom=bottom, parts=[(left, width, font, text)]))
    out = []
    for line in sorted(lines, key=lambda l: l["bottom"]):
        parts = sorted(line["parts"])
        at = None
        if len(parts) > 1 and re.fullmatch(r"[0-9]+|[xvi]+", parts[-1][3].strip()) and parts[-1][0] > RIGHT:
            at = parts.pop()[3].strip()
        text = ""
        for i, (left, width, font, piece) in enumerate(parts):
            gap = i and left - (parts[i - 1][0] + parts[i - 1][1]) > 2
            if gap and not text.endswith((" ", "“")) and piece not in ("”", "’", ",", ".") and not parts[i - 1][3].endswith("€"):
                text += " "
            text += piece
        text = re.sub(r"\s+", " ", text).strip()
        for wrong, right in FIXES:
            text = text.replace(wrong, right)
        widest = max(parts, key=lambda p: p[1])
        out.append(dict(left=parts[0][0], bottom=line["bottom"], font=fonts[widest[2]], text=text, at=at))
    return out


def kind(line):
    size, family = line["font"]
    plain = family.endswith("46dcae81")  # the font of the authors' names and of the page's own number
    if line["bottom"] < 80 or (plain and line["left"] > RIGHT):
        return None  # the running head; the page's own number
    if size == 24:
        return "title"
    if family.endswith(".I"):
        return "front"
    if size == 18:
        return "part"
    if size == 15:
        return "chapter"
    return "authors" if plain else "section"


def main(pdf):
    with tempfile.TemporaryDirectory() as folder:
        subprocess.run(["pdftohtml", "-xml", "-i", "-q", "-f", str(FIRST), "-l", str(LAST), pdf, f"{folder}/contents"], check=True)
        root = ET.parse(f"{folder}/contents.xml").getroot()
    quoted = lambda s: "'" + s.replace("'", "''") + "'"
    out, fonts, count = [HEAD], {}, {}
    for number, page in zip(NUMBERS, root.iter("page"), strict=True):
        out.append(f"- page: {number}\n  lines:")
        merged = []
        for line in printed_lines(page, fonts):
            k = kind(line)
            if not k:
                continue
            # a title's second printed line: the first has no page number yet
            if merged and merged[-1]["kind"] == k and merged[-1]["at"] is None and k in ("part", "chapter", "authors", "section"):
                merged[-1]["text"] += " " + line["text"]
                merged[-1]["at"] = line["at"]
                continue
            merged.append(dict(kind=k, text=line["text"], at=line["at"]))
        for m in merged:
            count[m["kind"]] = count.get(m["kind"], 0) + 1
            fields, text = [f"kind: {m['kind']}"], m["text"]
            if m["kind"] == "chapter":
                chapter, text = re.match(r"(\d+)\. (.*)", text).groups()
                fields.append(f"number: {chapter}")
            if m["kind"] == "part":
                label, text = re.match(r"(PART [IVX]+) (.*)", text).groups()
                fields.append(f"label: {label}")
            fields.append(f"text: {quoted(text)}")
            if m["at"]:
                fields.append(f"at: {quoted(m['at'])}")
            out.append("  - {" + ", ".join(fields) + "}")
    OUT.write_text("\n".join(out) + "\n")
    print(f"{OUT.name}: {len(NUMBERS)} pages;", ", ".join(f"{n} {k}" for k, n in count.items()))


if __name__ == "__main__":
    main(sys.argv[1])
