"""Verify the recorded split manifest has no cross-split names or image hashes."""
import json
from pathlib import Path


def audit(manifest: dict) -> None:
    seen_names, seen_hashes = {}, {}
    for split, records in manifest["splits"].items():
        for record in records:
            name, digest = record["file"], record["sha256"]
            for seen, key in ((seen_names, name), (seen_hashes, digest)):
                if key in seen and seen[key] != split:
                    raise ValueError(f"Cross-split overlap: {name} ({seen[key]} vs {split})")
                seen[key] = split
    print("Split audit passed:", {s: len(r) for s, r in manifest["splits"].items()})


if __name__ == "__main__":
    audit(json.loads(Path("data/split_manifest.json").read_text()))
