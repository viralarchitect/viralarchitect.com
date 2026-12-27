"""Check every tile of the published SVG against the source grid."""

import runpy
import sys
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

generator = runpy.run_path(str(Path(__file__).with_name("generate-emblem-svg.py")))

SVG_PATH = Path(__file__).resolve().parents[1] / "public" / "Viral-Architect-Logo.svg"


def tiles(root: ET.Element) -> Counter:
    return Counter(
        (rect.get("class"), *(float(rect.attrib[k]) for k in ("x", "y", "width", "height")))
        for rect in root.iter("{http://www.w3.org/2000/svg}rect")
        if rect.get("class") in ("bright-square", "dim-square")
    )


def main() -> None:
    expected = ET.fromstring(generator["build_svg"]())
    actual = ET.parse(SVG_PATH).getroot()
    if actual.get("viewBox") != expected.get("viewBox") or tiles(actual) != tiles(expected):
        sys.exit("Emblem pattern or tile geometry differs from the generator.")
    print("Verified all tile positions and dimensions", *generator["BRIGHT_PATTERN"], sep="\n")


if __name__ == "__main__":
    main()
