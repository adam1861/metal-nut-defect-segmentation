import random

import pytest

from scripts.audit_splits import audit
from training.preprocess_metal_nut import split_test_images


def test_seeded_split_is_reproducible_disjoint_and_excludes_unsupported(tmp_path):
    for label in ("good", "color", "scratch", "bent", "flip"):
        folder = tmp_path / label
        folder.mkdir()
        for i in range(10):
            (folder / f"{i}.png").touch()
    first = split_test_images(tmp_path, .6, .2, random.Random(42))
    second = split_test_images(tmp_path, .6, .2, random.Random(42))
    assert first == second
    assert {s: len(v) for s, v in first.items()} == {"train": 18, "val": 6, "test": 6}
    all_paths = [p for items in first.values() for p, label in items if label in {"good", "color", "scratch"}]
    assert len(set(all_paths)) == 30


def test_audit_detects_renamed_duplicate_content():
    with pytest.raises(ValueError, match="Cross-split overlap"):
        audit({"splits": {"train": [{"file": "a.png", "sha256": "same"}], "test": [{"file": "b.png", "sha256": "same"}]}})
