"""Ledger row writer tests: all §5 fields, Pending for unknowns, no overwrite without --force, hygiene gate."""
import pytest

from modules.platform_evidence import ledger


def test_all_fields_and_pending(tmp_path):
    p = ledger.write("CS-001", {}, root=tmp_path)
    text = p.read_text()
    assert p == tmp_path / "CS-001" / "ledger.md"
    for f in ledger.FIELDS:
        assert f"| {f} |" in text
    assert text.count("| Pending |") == len(ledger.FIELDS) - 1
    assert "| ID | CS-001 |" in text
    assert len(ledger.FIELDS) == 18


def test_set_values_and_force(tmp_path):
    ledger.write("T002-P0", ledger.parse_sets(["Title=OpenAPI path", "label=Implemented"]), root=tmp_path)
    with pytest.raises(FileExistsError):
        ledger.write("T002-P0", {}, root=tmp_path)
    p = ledger.write("T002-P0", {"Title": "x | y"}, force=True, root=tmp_path)
    assert "| Title | x \\| y |" in p.read_text()


def test_refusals(tmp_path):
    for bad in ("../x", "cs-001", "CS_001", ""):
        with pytest.raises(ValueError):
            ledger.write(bad, {}, root=tmp_path)
    with pytest.raises(ValueError):
        ledger.parse_sets(["Nope=1"])
    with pytest.raises(ValueError):
        ledger.write("CS-002", {"Proof links": "mail a.b" + "@" + "example.invalid"}, root=tmp_path)
    assert not (tmp_path / "CS-002").exists()
