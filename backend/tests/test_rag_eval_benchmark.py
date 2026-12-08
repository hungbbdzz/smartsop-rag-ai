"""
Regression & acceptance test suite for Milestone 5.1:
- Validates the 50-question SMT RAG ground-truth benchmark dataset (`data/eval/ground_truth_qa.json`)
- Verifies extended error-code extraction (`SP-203`, `ESD-01`, `SPI-301`, `E-204`, `PCB-D02`)
- Runs the reproducible offline benchmark across all 15 SOP/manual PDFs in `data/sops/`
  and enforces quantitative retrieval & anti-hallucination quality gates.
"""
import json
from pathlib import Path
import sys

from app.core.config import settings
from app.rag.retriever import extract_error_codes

BACKEND_DIR = Path(settings.BACKEND_DIR)
PROJECT_ROOT = Path(settings.PROJECT_ROOT)
SCRIPTS_DIR = BACKEND_DIR / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from eval_rag_benchmark import run_offline_benchmark  # noqa: E402

DATASET_PATH = PROJECT_ROOT / "data" / "eval" / "ground_truth_qa.json"
SOPS_DIR = PROJECT_ROOT / "data" / "sops"


def test_ground_truth_dataset_schema_and_coverage():
    """Verify 50 curated Q&A entries across 4 balanced categories referencing real PDFs."""
    assert DATASET_PATH.exists(), f"Missing dataset at {DATASET_PATH}"
    items = json.loads(DATASET_PATH.read_text(encoding="utf-8"))
    assert len(items) == 50, f"Expected 50 items, got {len(items)}"

    categories = {item["category"] for item in items}
    assert categories == {
        "explicit_error_code",
        "descriptive_symptom",
        "safety_maintenance",
        "out_of_domain",
    }

    for item in items:
        assert item["id"]
        assert item["question"].strip()
        if item["expected_refusal"]:
            assert item["expected_file"] is None
        else:
            expected_pdf = SOPS_DIR / item["expected_file"]
            assert expected_pdf.exists(), f"Referenced PDF missing: {expected_pdf}"
            assert len(item["expected_keywords"]) >= 1


def test_extract_extended_sop_error_codes():
    """Verify regex extracts newer SP-*, ESD-*, and SPI-* alarm codes alongside E-* and PCB-D*."""
    codes = extract_error_codes(
        "Check sp-203 bridging, ESD-01 wrist strap, SPI-301 volume alert, and E-204."
    )
    assert codes == ["SP-203", "ESD-01", "SPI-301", "E-204"]


def test_offline_rag_benchmark_quality_gates():
    """Run full 50-question offline retrieval benchmark across all 15 PDFs and enforce pass gates."""
    summary = run_offline_benchmark(dataset_path=DATASET_PATH, sops_dir=SOPS_DIR)
    metrics = summary["metrics"]

    assert summary["dataset_size"] == 50
    assert summary["corpus"]["pdf_count"] >= 15
    assert summary["corpus"]["chunk_count"] >= 600
    assert metrics["context_recall_at_k"] >= 0.85, f"Recall@5 too low: {metrics}"
    assert metrics["error_code_exact_hit_rate"] >= 0.90, f"ErrorCode hit too low: {metrics}"
    assert metrics["out_of_domain_refusal_accuracy"] >= 0.90, f"OOM refusal too low: {metrics}"
