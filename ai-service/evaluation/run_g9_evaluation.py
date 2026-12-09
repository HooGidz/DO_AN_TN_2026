import asyncio
import json
import math
import os
import statistics
import sys
import time
import tracemalloc
from collections import Counter
from pathlib import Path
from unittest.mock import patch


os.environ["PYTHON_DOTENV_DISABLED"] = "1"
os.environ["GROQ_API_KEY"] = ""

AI_SERVICE_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AI_SERVICE_DIR))

from agents.input_processor import InputProcessor
from agents.intent_classifier import IntentClassifier
from agents.orchestrator import Orchestrator
from tools import backend_client
from tools.qdrant_config import is_trusted_source_url, is_valid_iso_date


DATASET_PATH = Path(__file__).with_name("g9_chatbot_dataset.json")
CORPUS_PATH = AI_SERVICE_DIR / "knowledge_base" / "documents" / "seed_documents.json"


class FixtureResponse:
    status_code = 200

    def __init__(self, payload):
        self.payload = payload

    def json(self):
        return self.payload

    def raise_for_status(self):
        return None


def load_inputs():
    dataset = json.loads(DATASET_PATH.read_text(encoding="utf-8"))
    corpus = json.loads(CORPUS_PATH.read_text(encoding="utf-8"))
    return dataset, corpus


async def classify_cases(cases):
    classifier = IntentClassifier()
    orchestrator = Orchestrator()
    results = []
    for case in cases:
        message = case["input"]
        processed = {
            "message": message,
            "raw_message": message,
            "language": case.get("language", "vi"),
            "history": case.get("history", []),
        }
        intent_result = await classifier.run(processed)
        plan = orchestrator.orchestrate(
            intent_result.to_dict(),
            message,
            customer_id=case.get("customer_id"),
            context=case.get("context"),
            history=case.get("history", []),
        )
        results.append(
            {
                "case": case,
                "intent": intent_result.intent,
                "entities": intent_result.entities,
                "plan": plan,
            }
        )
    return results


def _per_class_metrics(labels, truth, predicted):
    result = {}
    false_positive_rates = []
    false_negative_rates = []
    f1_scores = []
    total = len(truth)
    for label in labels:
        true_positive = sum(
            expected == label and actual == label
            for expected, actual in zip(truth, predicted)
        )
        false_positive = sum(
            expected != label and actual == label
            for expected, actual in zip(truth, predicted)
        )
        false_negative = sum(
            expected == label and actual != label
            for expected, actual in zip(truth, predicted)
        )
        true_negative = total - true_positive - false_positive - false_negative
        precision = (
            true_positive / (true_positive + false_positive)
            if true_positive + false_positive
            else 0.0
        )
        recall = (
            true_positive / (true_positive + false_negative)
            if true_positive + false_negative
            else 0.0
        )
        f1 = (
            2 * precision * recall / (precision + recall)
            if precision + recall
            else 0.0
        )
        false_positive_rate = (
            false_positive / (false_positive + true_negative)
            if false_positive + true_negative
            else 0.0
        )
        false_negative_rate = (
            false_negative / (false_negative + true_positive)
            if false_negative + true_positive
            else 0.0
        )
        result[label] = {
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1": round(f1, 4),
            "false_positive_rate": round(false_positive_rate, 4),
            "false_negative_rate": round(false_negative_rate, 4),
            "support": sum(expected == label for expected in truth),
        }
        f1_scores.append(f1)
        false_positive_rates.append(false_positive_rate)
        false_negative_rates.append(false_negative_rate)
    return result, f1_scores, false_positive_rates, false_negative_rates


def intent_report(results):
    truth = [item["case"]["expected_intent"] for item in results]
    predicted = [item["intent"] for item in results]
    labels = sorted(set(truth) | set(predicted))
    per_class, f1, fpr, fnr = _per_class_metrics(labels, truth, predicted)
    matrix = {
        actual: {
            detected: sum(
                expected == actual and prediction == detected
                for expected, prediction in zip(truth, predicted)
            )
            for detected in labels
        }
        for actual in labels
    }
    return {
        "sample_count": len(results),
        "accuracy": round(
            sum(expected == actual for expected, actual in zip(truth, predicted))
            / len(truth),
            4,
        ),
        "macro_f1": round(statistics.mean(f1), 4) if f1 else 0.0,
        "macro_false_positive_rate": round(statistics.mean(fpr), 4) if fpr else 0.0,
        "macro_false_negative_rate": round(statistics.mean(fnr), 4) if fnr else 0.0,
        "unknown_rate": round(
            sum(actual == "UNKNOWN" for actual in predicted) / len(predicted),
            4,
        ),
        "per_class": per_class,
        "confusion_matrix": matrix,
        "misclassifications": [
            {
                "id": item["case"]["id"],
                "expected": item["case"]["expected_intent"],
                "predicted": item["intent"],
                "input": item["case"]["input"],
            }
            for item in results
            if item["case"]["expected_intent"] != item["intent"]
        ],
    }


def action_report(results):
    checked_cases = 0
    exact_cases = 0
    observed_actions = 0
    expected_actions = 0
    extra_actions = 0
    missing_actions = 0
    filter_checks = 0
    filter_matches = 0
    template_checks = 0
    template_matches = 0
    response_mode_checks = 0
    response_mode_matches = 0
    multi_cases = []

    for item in results:
        case = item["case"]
        plan = item["plan"]
        expected = case.get("expected_actions")
        observed = [
            action.get("action_type")
            for action in plan.get("actions", [])
            if isinstance(action, dict)
        ]
        if expected is not None:
            checked_cases += 1
            exact_cases += observed == expected
            observed_counts = Counter(observed)
            expected_counts = Counter(expected)
            observed_actions += len(observed)
            expected_actions += len(expected)
            extra_actions += sum((observed_counts - expected_counts).values())
            missing_actions += sum((expected_counts - observed_counts).values())
            if case.get("category") == "multi_intent":
                multi_cases.append(observed == expected)

        if "expected_response_mode" in case:
            filter_checks += len(case.get("expected_filters", {}))
            response_mode_checks += 1
            response_mode_matches += (
                plan.get("response_mode") == case["expected_response_mode"]
            )
            arguments = plan.get("actions", [{}])[0].get("arguments", {}) if plan.get("actions") else {}
            criteria = arguments.get("criteria", arguments)
            for key, value in case.get("expected_filters", {}).items():
                filter_matches += criteria.get(key) == value
            if case.get("expected_response_mode") is not None:
                template_checks += "expected_template_intents" in case
                if "expected_template_intents" in case:
                    template_matches += (
                        plan.get("template_intents", [])
                        == case["expected_template_intents"]
                    )

    return {
        "cases_checked": checked_cases,
        "exact_action_plan_accuracy": round(exact_cases / checked_cases, 4)
        if checked_cases
        else None,
        "observed_action_count": observed_actions,
        "unexpected_action_rate": round(extra_actions / observed_actions, 4)
        if observed_actions
        else 0.0,
        "missing_action_rate": round(missing_actions / expected_actions, 4)
        if expected_actions
        else 0.0,
        "filter_assertions": filter_checks,
        "filter_correctness": round(filter_matches / filter_checks, 4)
        if filter_checks
        else None,
        "response_mode_checks": response_mode_checks,
        "response_mode_accuracy": round(
            response_mode_matches / response_mode_checks, 4
        )
        if response_mode_checks
        else None,
        "faq_template_assertions": template_checks,
        "faq_template_exact_accuracy": round(template_matches / template_checks, 4)
        if template_checks
        else None,
        "multi_intent_exact_action_accuracy": round(
            sum(multi_cases) / len(multi_cases), 4
        )
        if multi_cases
        else None,
        "action_execution": "NOT RUN; this evaluation only builds plans.",
    }


def _fixture_backend_response(url, params=None, **_kwargs):
    dataset, _ = load_inputs()
    if url.endswith("/api/products/filters"):
        categories = sorted(
            {item["categoryname"] for item in dataset["product_fixtures"]}
        )
        brands = sorted({item["Brands"] for item in dataset["product_fixtures"]})
        return FixtureResponse(
            {
                "success": True,
                "data": {
                    "categories": [
                        {
                            "Category_ID": index,
                            "CategoryName": name,
                            "alias": name.lower().replace(" ", "-"),
                        }
                        for index, name in enumerate(categories, 1)
                    ],
                    "brands": [
                        {
                            "Brand_ID": index,
                            "BrandName": name,
                            "alias": name.lower().replace(" ", "-"),
                        }
                        for index, name in enumerate(brands, 1)
                    ],
                },
            }
        )
    if url.endswith("/api/products/skintypes"):
        skin_types = sorted({item["skintype"] for item in dataset["product_fixtures"]})
        return FixtureResponse(
            {
                "success": True,
                "data": [{"skintype": value} for value in skin_types],
            }
        )
    if url.endswith("/api/products"):
        params = params or {}
        categories = {
            name.lower().replace(" ", "-"): name
            for name in {item["categoryname"] for item in dataset["product_fixtures"]}
        }
        brands = {
            name.lower().replace(" ", "-"): name
            for name in {item["Brands"] for item in dataset["product_fixtures"]}
        }
        products = dataset["product_fixtures"]
        if params.get("category") in categories:
            category = categories[params["category"]]
            products = [
                product
                for product in products
                if product["categoryname"] == category
            ]
        if params.get("brand") in brands:
            brand = brands[params["brand"]]
            products = [
                product for product in products if product["Brands"] == brand
            ]
        if params.get("skintype"):
            products = [
                product
                for product in products
                if product["skintype"] == params["skintype"]
            ]
        if params.get("minPrice") is not None:
            products = [
                product
                for product in products
                if product.get("price", 0) >= int(params["minPrice"])
            ]
        if params.get("maxPrice") is not None:
            products = [
                product
                for product in products
                if product.get("price", 0) <= int(params["maxPrice"])
            ]
        search = str(params.get("search", "")).casefold().strip()
        if search:
            products = [
                product
                for product in products
                if search
                in " ".join(str(value) for value in product.values()).casefold()
            ]
        return FixtureResponse(
            {
                "success": True,
                "data": products,
                "total": len(products),
            }
        )
    raise AssertionError("Unexpected synthetic backend URL.")


def product_report(dataset, results):
    by_id = {item["case"]["id"]: item for item in results}
    fixture_checks = []
    precisions = []
    recalls = []
    empty_checks = []
    filter_total = 0
    filter_correct = 0

    for evaluation_case in dataset["product_search_cases"]:
        item = by_id[evaluation_case["case_id"]]
        actions = item["plan"].get("actions", [])
        if not actions or actions[0].get("action_type") != "search_products":
            actual_ids = []
            applied_filters = {}
        else:
            arguments = actions[0].get("arguments", {})
            criteria = arguments.get("criteria", {})
            expected_filters = item["case"].get("expected_filters", {})
            for key, value in expected_filters.items():
                filter_total += 1
                filter_correct += criteria.get(key) == value
            with patch.object(
                backend_client,
                "_request_with_retry",
                side_effect=_fixture_backend_response,
            ):
                response = backend_client.search_catalog(
                    item["case"]["input"],
                    criteria,
                )
            actual_ids = [
                product.get("product_id")
                for product in response.get("items", [])
                if isinstance(product, dict)
            ]
            applied_filters = response.get("applied_filters", {})

        expected_ids = evaluation_case["expected_product_ids"]
        top_k = evaluation_case.get("top_k", 5)
        returned = actual_ids[:top_k]
        relevant = set(expected_ids)
        hits = len(set(returned) & relevant)
        if relevant:
            denominator = min(top_k, len(returned))
            precisions.append(hits / denominator if denominator else 0.0)
            recalls.append(hits / len(relevant))
        else:
            empty_checks.append(not returned)
        fixture_checks.append(
            {
                "case_id": evaluation_case["case_id"],
                "expected_ids": expected_ids,
                "returned_ids": returned,
                "applied_filters": applied_filters,
                "empty_result_correct": not returned if not relevant else None,
            }
        )

    return {
        "data_source": "synthetic fixture backend; not the HOOGI catalog",
        "cases": len(fixture_checks),
        "mean_precision_at_k_nonempty_cases": round(statistics.mean(precisions), 4)
        if precisions
        else None,
        "mean_recall_at_k_nonempty_cases": round(statistics.mean(recalls), 4)
        if recalls
        else None,
        "empty_result_correctness": round(
            sum(empty_checks) / len(empty_checks), 4
        )
        if empty_checks
        else None,
        "filter_assertions": filter_total,
        "filter_correctness": round(filter_correct / filter_total, 4)
        if filter_total
        else None,
        "details": fixture_checks,
        "metric_definition": (
            "Per-query precision uses hits divided by min(K, returned result count); "
            "recall uses hits divided by expected relevant fixture IDs. Empty expected "
            "sets are evaluated separately."
        ),
    }


def corpus_report(dataset, corpus):
    documents = {item.get("document_id"): item for item in corpus}
    source_count = 0
    valid_source_count = 0
    corpus_ids = set(documents)
    expected_ids = {
        document_id
        for case in dataset["rag_cases"]
        for document_id in case["expected_relevant_document_ids"]
    }
    for document in corpus:
        for source in document.get("sources", []):
            source_count += 1
            valid_source_count += bool(
                is_trusted_source_url(source.get("source_url"))
                and is_valid_iso_date(source.get("accessed_at"))
            )
    return {
        "seed_document_count": len(corpus),
        "unique_document_ids": len(corpus_ids) == len(corpus),
        "rag_cases": len(dataset["rag_cases"]),
        "expected_document_ids_present": sorted(expected_ids - corpus_ids) == [],
        "missing_expected_document_ids": sorted(expected_ids - corpus_ids),
        "source_url_and_date_structural_validity": round(
            valid_source_count / source_count, 4
        )
        if source_count
        else None,
        "clinically_reviewed_documents": sum(
            document.get("review_status") == "clinically_reviewed"
            for document in corpus
        ),
        "retrieval_metrics": "NOT VERIFIED; no Qdrant endpoint was confirmed safe to query.",
        "url_reachability_and_clinical_review": "NOT VERIFIED; no external source fetch or clinician review was performed.",
    }


def _percentile(samples, percentile):
    ordered = sorted(samples)
    index = max(0, math.ceil(percentile * len(ordered)) - 1)
    return ordered[index]


async def _run_local_pipeline(input_processor, classifier, orchestrator, case, number):
    start = time.perf_counter()
    processed = input_processor.process(
        f"g9-benchmark-{number}",
        case["input"],
    )
    processed_ms = (time.perf_counter() - start) * 1000

    start = time.perf_counter()
    intent = await classifier.run(processed)
    classifier_ms = (time.perf_counter() - start) * 1000

    start = time.perf_counter()
    orchestrator.orchestrate(
        intent.to_dict(),
        processed.message,
        customer_id="synthetic-benchmark-user",
    )
    planner_ms = (time.perf_counter() - start) * 1000
    return {
        "processor_ms": processed_ms,
        "classifier_ms": classifier_ms,
        "planner_ms": planner_ms,
        "total_ms": processed_ms + classifier_ms + planner_ms,
    }


async def benchmark(dataset, samples_per_concurrency=50):
    scenario_ids = (
        "greet-01",
        "faq-shipping-01",
        "product-search-01",
        "product-detail-01",
        "recommend-01",
        "skincare-advice-02",
        "multi-03",
        "unknown-01",
    )
    cases_by_id = {case["id"]: case for case in dataset["cases"]}
    input_processor = InputProcessor()
    classifier = IntentClassifier()
    orchestrator = Orchestrator()

    results = {}
    tracemalloc.start()
    for scenario_id in scenario_ids:
        sample_case = cases_by_id[scenario_id]
        results[scenario_id] = {}
        for batch_size in (1, 5, 10):
            for index in range(5):
                await _run_local_pipeline(
                    input_processor,
                    classifier,
                    orchestrator,
                    sample_case,
                    f"warmup-{scenario_id}-{batch_size}-{index}",
                )
            latencies = {
                "processor_ms": [],
                "classifier_ms": [],
                "planner_ms": [],
                "total_ms": [],
            }
            total_requests = batch_size * samples_per_concurrency
            start = time.perf_counter()
            for batch in range(samples_per_concurrency):
                batch_results = await asyncio.gather(
                    *[
                        _run_local_pipeline(
                            input_processor,
                            classifier,
                            orchestrator,
                            sample_case,
                            f"{scenario_id}-{batch_size}-{batch}-{worker}",
                        )
                        for worker in range(batch_size)
                    ]
                )
                for result in batch_results:
                    for stage, duration in result.items():
                        latencies[stage].append(duration)
            elapsed = time.perf_counter() - start
            results[scenario_id][str(batch_size)] = {
                "requests": total_requests,
                "batch_size": batch_size,
                "warmup_requests": 5,
                "p50_ms": {
                    stage: round(_percentile(values, 0.50), 3)
                    for stage, values in latencies.items()
                },
                "p95_ms": {
                    stage: round(_percentile(values, 0.95), 3)
                    for stage, values in latencies.items()
                },
                "p99_ms": None,
                "throughput_requests_per_second": round(total_requests / elapsed, 2),
                "errors": 0,
                "elapsed_seconds": round(elapsed, 3),
            }

    multi_action_samples = []
    multi_action_intent = {
        "intent": "PRODUCT.SEARCH",
        "confidence": 0.95,
        "entities": {"product_category": "serum"},
        "secondary_intents": ["CLINIC.SERVICE"],
    }
    for _ in range(200):
        start = time.perf_counter()
        plan = orchestrator.orchestrate(
            multi_action_intent,
            "Tìm serum và dịch vụ soi da.",
        )
        multi_action_samples.append((time.perf_counter() - start) * 1000)
        if len(plan["actions"]) != 2:
            raise AssertionError("Synthetic multi-action planner case did not create two actions.")
    _, peak_bytes = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    return {
        "scope": "In-process InputProcessor + offline IntentClassifier + Orchestrator; no executor or external dependency.",
        "scenarios": list(scenario_ids),
        "sample_count_per_batch_size": samples_per_concurrency,
        "batch_sizes": [1, 5, 10],
        "concurrency_status": (
            "NOT VERIFIED; asyncio batch sizes do not create concurrent CPU work "
            "because the offline pipeline is synchronous between await points."
        ),
        "measured_request_count_per_scenario": (
            samples_per_concurrency * sum((1, 5, 10))
        ),
        "measured_request_count_total": (
            len(scenario_ids) * samples_per_concurrency * sum((1, 5, 10))
        ),
        "warmup_requests_per_scenario_and_batch_size": 5,
        "warmup_requests_total": len(scenario_ids) * 3 * 5,
        "p99_note": "Not reported: this microbenchmark is not a representative end-to-end tail-latency sample.",
        "python_tracemalloc_peak_mib": round(peak_bytes / (1024 * 1024), 3),
        "process_cpu_and_os_rss": "NOT MEASURED",
        "results": results,
        "synthetic_multi_action_planner": {
            "scope": "Orchestrator-only with a supplied, validated two-intent plan; not an end-to-end request.",
            "sample_count": len(multi_action_samples),
            "p50_ms": round(_percentile(multi_action_samples, 0.50), 3),
            "p95_ms": round(_percentile(multi_action_samples, 0.95), 3),
        },
    }


async def run():
    dataset, corpus = load_inputs()
    results = await classify_cases(dataset["cases"])
    report = {
        "dataset_id": dataset["dataset_id"],
        "dataset_cases": len(dataset["cases"]),
        "security_dataset_cases": len(dataset.get("security_cases", [])),
        "dataset_categories": dict(
            sorted(Counter(case["category"] for case in dataset["cases"]).items())
        ),
        "classifier_mode": "offline heuristic; GROQ_API_KEY is blank for this process",
        "intent": intent_report(results),
        "action_planning": action_report(results),
        "product_search": product_report(dataset, results),
        "rag_corpus": corpus_report(dataset, corpus),
        "performance_microbenchmark": await benchmark(dataset),
        "integration_status": {
            "postgresql": "WAIVED; CHATBOT_TEST_DATABASE_URL is absent",
            "qdrant": "NOT VERIFIED; no safe local/test endpoint was confirmed",
            "groq": "MOCK/OFFLINE; no network request was made",
            "business_backend": "MOCK; synthetic fixture transport only",
            "express_fastapi_e2e": "NOT VERIFIED; no isolated end-to-end test environment was available",
        },
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    asyncio.run(run())
