"""The pyglossary and python-idzip side of `stardict-cross-check.ts`.

Takes the directory of the StarDict fixtures and an empty working directory,
and leaves in the latter what the two tools make of the fixtures, for the
caller to compare.
"""

import json
import sys
from pathlib import Path

import idzip
from pyglossary.glossary_v2 import Glossary
from pyglossary.plugins.stardict import reader as stardict_reader


def read(ifo: Path) -> dict:
    """What pyglossary reads from the dictionary of the `.ifo` file."""
    glossary = Glossary()
    if not glossary.directRead(str(ifo), formatName="Stardict"):
        sys.exit(f"pyglossary cannot open {ifo.name}")
    entries = [
        {"words": entry.l_term, "definition": entry.defi}
        for entry in glossary
    ]
    return {"bookname": glossary.getInfo("name"), "entries": entries}


def write(words: list, ifo: Path) -> None:
    """A StarDict dictionary of the word list, as pyglossary writes it."""
    glossary = Glossary()
    glossary.setInfo("bookname", "Written by pyglossary")
    for word in words:
        glossary.addEntry(
            glossary.newEntry(
                [word["headword"], *word.get("synonyms", [])],
                word["definition"] * word.get("repeat", 1),
                defiFormat="m",
            )
        )
    glossary.write(str(ifo), formatName="Stardict", sametypesequence="m")


def unpack(packed: Path) -> bytes:
    """The data of a dictzip file, which idzip reads chunk by chunk.

    Reading again from places all over it, the last first, also has idzip find
    each place through the lengths of the chunks.
    """
    with idzip.open(str(packed)) as file:
        data = file.read()
        for start in reversed(range(0, len(data), 700)):
            file.seek(start)
            if file.read(100) != data[start : start + 100]:
                sys.exit(f"idzip reads {packed.name} differently at {start}")
    return data


def main(fixtures: Path, work: Path) -> None:
    """Writes `read.json`, `written/` and the unpacked dictzip files."""
    Glossary.init()
    # pyglossary refuses a sametypesequence of several types, which the format
    # allows and its own parser of an article handles: only the refusal goes.
    stardict_reader._verifySameTypeSequence = lambda sequence: True

    expected = json.loads((fixtures / "expected.json").read_text("utf-8"))
    result = {name: read(fixtures / f"{name}.ifo") for name in expected}
    (work / "read.json").write_text(json.dumps(result), "utf-8")

    source = json.loads((fixtures / "source/words.json").read_text("utf-8"))
    write(source["words"], work / "written/pyglossary.ifo")

    for packed in ("compressed.dict.dz", "compressed.syn.dz"):
        (work / packed.removesuffix(".dz")).write_bytes(unpack(fixtures / packed))


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
