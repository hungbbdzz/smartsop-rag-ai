"""
Quantitative RAG benchmark runner for SmartSOP AI.

Supports two execution modes:
- `--mode offline`: Uses deterministic 2048-dim hashed-token embeddings and an isolated
  ChromaDB store indexing every PDF in `data/sops/` (fast, reproducible, zero network/API cost).
- `--mode live`: Uses the configured `BAAI/bge-m3` ChromaDB collection and active LLM provider
  for end-to-end generation + latency evaluation.
"""
import argparse
from collections import defaultdict
import hashlib
import json
import math
from pathlib import Path
import re
import statistics
import sys
import tempfile
import time
from typing import Any, Dict, List, Optional

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.rag.embeddings import ChromaEmbeddingFunction
from app.rag.retriever import SOPRetriever, get_retriever
from app.rag.vector_store import VectorStoreService
from app.utils.chunker import chunk_document
from app.utils.pdf_parser import parse_pdf_document

DEFAULT_DATASET_PATH = PROJECT_ROOT / "data" / "eval" / "ground_truth_qa.json"
DEFAULT_RESULTS_PATH = PROJECT_ROOT / "data" / "eval" / "benchmark_results.json"
DEFAULT_REPORT_PATH = PROJECT_ROOT / "data" / "eval" / "benchmark_report.md"
SOPS_DIR = PROJECT_ROOT / "data" / "sops"

# Offline bag-of-tokens hash cosine similarity runs on lexical overlap after stopword removal.
OFFLINE_SIMILARITY_THRESHOLD = 0.19

_STOPWORDS = frozenset({
    "a", "an", "and", "are", "as", "at", "be", "by", "can", "do", "does",
    "for", "from", "give", "how", "i", "if", "in", "is", "it", "me", "must",
    "of", "on", "or", "should", "that", "the", "their", "this", "to", "what",
    "when", "which", "with", "you",
})


def offline_hash_encode(texts: List[str]) -> List[List[float]]:
    """Deterministic L2-normalized 2048-dim hashed-token encoder for reproducible offline runs."""
    vectors: List[List[float]] = []
    for text in texts:
        vec = [0.0] * 2048
        raw_tokens = set(re.findall(r"[a-z0-9\-_]+", text.lower()))
        tokens = [t for t in raw_tokens if len(t) > 1 and t not in _STOPWORDS] or list(raw_tokens)
        for tok in tokens:
            digest = hashlib.sha256(tok.encode("utf-8")).digest()
            idx = int.from_bytes(digest[:4], "big") % 2048
            weight = 2.0 if ("-" in tok or any(ch.isdigit() for ch in tok)) else 1.0
            vec[idx] += weight
        norm = math.sqrt(sum(v * v for v in vec)) or 1.0
        vectors.append([v / norm for v in vec])
    return vectors


def _percentile(values: List[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = (len(ordered) - 1) * (pct / 100.0)
    lo = math.floor(idx)
    hi = math.ceil(idx)
    if lo == hi:
        return round(ordered[lo], 2)
    frac = idx - lo
    return round(ordered[lo] * (1.0 - frac) + ordered[hi] * frac, 2)


def _evaluate_retriever(
    dataset: List[Dict[str, Any]],
    retriever: SOPRetriever,
    *,
    mode: str,
    corpus_pdfs: int,
    corpus_chunks: int,
    top_k: int = 5,
) -> Dict[str, Any]:
    item_results: List[Dict[str, Any]] = []
    latencies_ms: List[float] = []

    in_domain_total = 0
    in_domain_doc_hits = 0
    in_domain_kw_hits = 0
    in_domain_full_recall = 0

    explicit_total = 0
    explicit_hits = 0

    oom_total = 0
    oom_refusals = 0

    category_stats: Dict[str, Dict[str, int]] = defaultdict(lambda: {"total": 0, "passed": 0})

    for item in dataset:
        qid = item["id"]
        category = item["category"]
        question = item["question"]
        expected_file = item.get("expected_file")
        expected_keywords = item.get("expected_keywords") or []
        expected_refusal = bool(item.get("expected_refusal", False))

        t0 = time.perf_counter()
        ret = retriever.retrieve(question, top_k=top_k)
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        latencies_ms.append(elapsed_ms)

        chunks = ret.get("chunks") or []
        is_refused = bool(ret.get("is_out_of_domain")) or not chunks
        top_score = float(ret.get("top_score", 0.0))
        retrieved_files = [
            str((c.get("metadata") or {}).get("source_file") or "")
            for c in chunks
        ]
        combined_text = "\n".join(c.get("content") or "" for c in chunks).lower()

        category_stats[category]["total"] += 1

        if expected_refusal:
            oom_total += 1
            passed = is_refused
            if passed:
                oom_refusals += 1
                category_stats[category]["passed"] += 1

            item_results.append({
                "id": qid,
                "category": category,
                "expected_refusal": True,
                "actual_refusal": is_refused,
                "top_score": top_score,
                "latency_ms": elapsed_ms,
                "passed": passed,
            })
            continue

        in_domain_total += 1
        doc_hit = bool(expected_file and expected_file in retrieved_files and not is_refused)
        matched_kws = [kw for kw in expected_keywords if kw.lower() in combined_text]
        kw_ratio = (
            len(matched_kws) / len(expected_keywords) if expected_keywords else 1.0
        )
        kw_hit = kw_ratio >= 0.5
        passed = doc_hit and kw_hit

        if doc_hit:
            in_domain_doc_hits += 1
        if kw_hit:
            in_domain_kw_hits += 1
        if passed:
            in_domain_full_recall += 1
            category_stats[category]["passed"] += 1

        if category == "explicit_error_code":
            explicit_total += 1
            if passed:
                explicit_hits += 1

        item_results.append({
            "id": qid,
            "category": category,
            "expected_file": expected_file,
            "retrieved_top_file": retrieved_files[0] if retrieved_files else None,
            "doc_hit": doc_hit,
            "matched_keywords": matched_kws,
            "expected_keywords": expected_keywords,
            "actual_refusal": is_refused,
            "top_score": top_score,
            "latency_ms": elapsed_ms,
            "passed": passed,
        })

    context_recall = (
        round(in_domain_full_recall / in_domain_total, 4) if in_domain_total else 0.0
    )
    doc_recall = (
        round(in_domain_doc_hits / in_domain_total, 4) if in_domain_total else 0.0
    )
    error_code_hit_rate = (
        round(explicit_hits / explicit_total, 4) if explicit_total else 0.0
    )
    oom_refusal_accuracy = (
        round(oom_refusals / oom_total, 4) if oom_total else 0.0
    )

    return {
        "mode": mode,
        "dataset_size": len(dataset),
        "corpus": {
            "pdf_count": corpus_pdfs,
            "chunk_count": corpus_chunks,
        },
        "metrics": {
            "in_domain_total": in_domain_total,
            "in_domain_doc_recall_at_k": doc_recall,
            "context_recall_at_k": context_recall,
            "error_code_exact_hit_rate": error_code_hit_rate,
            "out_of_domain_total": oom_total,
            "out_of_domain_refusal_accuracy": oom_refusal_accuracy,
            "latency_mean_ms": round(statistics.mean(latencies_ms), 2) if latencies_ms else 0.0,
            "latency_p50_ms": _percentile(latencies_ms, 50),
            "latency_p95_ms": _percentile(latencies_ms, 95),
        },
        "by_category": {
            cat: {
                **vals,
                "accuracy": round(vals["passed"] / vals["total"], 4) if vals["total"] else 0.0,
            }
            for cat, vals in category_stats.items()
        },
        "items": item_results,
    }


def run_offline_benchmark(
    dataset_path: Path = DEFAULT_DATASET_PATH,
    sops_dir: Path = SOPS_DIR,
    top_k: int = 5,
    similarity_threshold: float = OFFLINE_SIMILARITY_THRESHOLD,
) -> Dict[str, Any]:
    """Index all PDFs in `data/sops/` into a temporary ChromaDB store and benchmark 50 QA items."""
    dataset = json.loads(dataset_path.read_text(encoding="utf-8"))
    pdfs = sorted(sops_dir.glob("*.pdf"))

    with tempfile.TemporaryDirectory(prefix="smartsop_eval_", ignore_cleanup_errors=True) as tmpdir:
        ef = ChromaEmbeddingFunction(
            encode_fn=offline_hash_encode,
            model_name="offline-hash-2048d",
        )
        vs = VectorStoreService(
            persist_dir=Path(tmpdir) / "chromadb",
            collection_name="eval_sops",
            embedding_function=ef,
        )

        total_chunks = 0
        for idx, pdf_path in enumerate(pdfs, start=1):
            parsed = parse_pdf_document(pdf_path)
            chunks = chunk_document(parsed)
            vs.upsert_chunks(
                doc_id=f"eval-doc-{idx:03d}",
                chunks=chunks,
                source_file=pdf_path.name,
                doc_code=pdf_path.stem,
            )
            total_chunks += len(chunks)

        retriever = SOPRetriever(
            vector_store=vs,
            similarity_threshold=similarity_threshold,
        )
        try:
            return _evaluate_retriever(
                dataset,
                retriever,
                mode="offline",
                corpus_pdfs=len(pdfs),
                corpus_chunks=total_chunks,
                top_k=top_k,
            )
        finally:
            if hasattr(vs.client, "clear_system_cache"):
                vs.client.clear_system_cache()


def run_live_benchmark(
    dataset_path: Path = DEFAULT_DATASET_PATH,
    top_k: int = 5,
) -> Dict[str, Any]:
    """Benchmark against the live persistent ChromaDB collection (`BAAI/bge-m3`)."""
    dataset = json.loads(dataset_path.read_text(encoding="utf-8"))
    retriever = get_retriever()
    vs = retriever._get_vs()
    return _evaluate_retriever(
        dataset,
        retriever,
        mode="live",
        corpus_pdfs=len(list(SOPS_DIR.glob("*.pdf"))),
        corpus_chunks=vs.count(),
        top_k=top_k,
    )


def format_markdown_report(summary: Dict[str, Any]) -> str:
    metrics = summary["metrics"]
    by_cat = summary["by_category"]
    failed_items = [item for item in summary["items"] if not item["passed"]]

    lines = [
        "# SmartSOP AI — RAG Evaluation Benchmark Report",
        "",
        f"- **Execution Mode:** `{summary['mode']}`",
        f"- **Ground-Truth Dataset:** {summary['dataset_size']} curated queries (`data/eval/ground_truth_qa.json`)",
        f"- **Indexed Corpus:** {summary['corpus']['pdf_count']} PDFs ({summary['corpus']['chunk_count']} Table-Aware chunks)",
        "",
        "## 1. Summary Metrics",
        "",
        "| Metric | Observed Value | Notes |",
        "| :--- | :---: | :--- |",
        f"| **Context Recall@5 (Doc + Keywords)** | **{metrics['context_recall_at_k'] * 100:.2f}%** | {metrics['in_domain_total']} in-domain queries |",
        f"| **Document Recall@5 (File Match)** | **{metrics['in_domain_doc_recall_at_k'] * 100:.2f}%** | Expected SOP filename in top-5 chunks |",
        f"| **Error-Code Exact Hit Rate** | **{metrics['error_code_exact_hit_rate'] * 100:.2f}%** | Explicit equipment alarm & defect codes |",
        f"| **Out-of-Domain Refusal Accuracy** | **{metrics['out_of_domain_refusal_accuracy'] * 100:.2f}%** | Anti-hallucination gate on {metrics['out_of_domain_total']} trap queries |",
        f"| **Retrieval Latency (Mean / P50 / P95)** | **{metrics['latency_mean_ms']} / {metrics['latency_p50_ms']} / {metrics['latency_p95_ms']} ms** | End-to-end `SOPRetriever.retrieve()` |",
        "",
        "## 2. Category Breakdown",
        "",
        "| Category | Passed | Total | Accuracy |",
        "| :--- | :---: | :---: | :---: |",
    ]
    for cat, stats in by_cat.items():
        lines.append(
            f"| `{cat}` | {stats['passed']} | {stats['total']} | {stats['accuracy'] * 100:.1f}% |"
        )

    lines.extend([
        "",
        "## 3. Failed / Edge Cases",
        "",
    ])
    if not failed_items:
        lines.append("All 50 evaluation queries passed every retrieval and refusal gate.")
    else:
        for item in failed_items:
            lines.append(
                f"- `{item['id']}` ({item['category']}): top_score={item['top_score']}, "
                f"expected={item.get('expected_file') or 'REFUSAL'}, "
                f"got={item.get('retrieved_top_file') if not item.get('actual_refusal') else 'REFUSAL'}"
            )

    lines.append("")
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run SmartSOP AI RAG quantitative benchmark.")
    parser.add_argument(
        "--mode",
        choices=["offline", "live"],
        default="offline",
        help="Evaluation mode: offline (hash encoder) or live (BAAI/bge-m3).",
    )
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET_PATH)
    parser.add_argument("--results-out", type=Path, default=DEFAULT_RESULTS_PATH)
    parser.add_argument("--report-out", type=Path, default=DEFAULT_REPORT_PATH)
    args = parser.parse_args()

    summary = (
        run_offline_benchmark(args.dataset)
        if args.mode == "offline"
        else run_live_benchmark(args.dataset)
    )

    args.results_out.parent.mkdir(parents=True, exist_ok=True)
    args.results_out.write_text(
        json.dumps(summary, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    args.report_out.write_text(format_markdown_report(summary), encoding="utf-8")

    m = summary["metrics"]
    print(
        f"[{summary['mode'].upper()}] PDFs={summary['corpus']['pdf_count']} | "
        f"Chunks={summary['corpus']['chunk_count']} | "
        f"Recall@5={m['context_recall_at_k']*100:.1f}% | "
        f"ErrorCode={m['error_code_exact_hit_rate']*100:.1f}% | "
        f"OOM_Refusal={m['out_of_domain_refusal_accuracy']*100:.1f}% | "
        f"Latency P95={m['latency_p95_ms']}ms"
    )


if __name__ == "__main__":
    main()
