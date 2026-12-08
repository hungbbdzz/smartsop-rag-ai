# SmartSOP AI — RAG Evaluation Benchmark Report

- **Execution Mode:** `offline`
- **Ground-Truth Dataset:** 50 curated queries (`data/eval/ground_truth_qa.json`)
- **Indexed Corpus:** 15 PDFs (642 Table-Aware chunks)

## 1. Summary Metrics

| Metric | Observed Value | Notes |
| :--- | :---: | :--- |
| **Context Recall@5 (Doc + Keywords)** | **95.00%** | 40 in-domain queries |
| **Document Recall@5 (File Match)** | **95.00%** | Expected SOP filename in top-5 chunks |
| **Error-Code Exact Hit Rate** | **100.00%** | Explicit equipment alarm & defect codes |
| **Out-of-Domain Refusal Accuracy** | **100.00%** | Anti-hallucination gate on 10 trap queries |
| **Retrieval Latency (Mean / P50 / P95)** | **13.78 / 2.92 / 36.21 ms** | End-to-end `SOPRetriever.retrieve()` |

## 2. Category Breakdown

| Category | Passed | Total | Accuracy |
| :--- | :---: | :---: | :---: |
| `explicit_error_code` | 15 | 15 | 100.0% |
| `descriptive_symptom` | 11 | 13 | 84.6% |
| `safety_maintenance` | 12 | 12 | 100.0% |
| `out_of_domain` | 10 | 10 | 100.0% |

## 3. Failed / Edge Cases

- `QA-16` (descriptive_symptom): top_score=0.2132, expected=SOP_REFLOW_002_Reflow_Soldering_Defects_Remedies.pdf, got=NXP_AN10365_Surface_Mount_Reflow_Soldering.pdf
- `QA-18` (descriptive_symptom): top_score=0.25, expected=SOP_REFLOW_002_Reflow_Soldering_Defects_Remedies.pdf, got=NXP_AN10365_Surface_Mount_Reflow_Soldering.pdf
