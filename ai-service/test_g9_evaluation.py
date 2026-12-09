import json
import unittest
from pathlib import Path


class G9EvaluationDatasetTests(unittest.TestCase):
    def setUp(self):
        self.path = (
            Path(__file__).resolve().parent
            / "evaluation"
            / "g9_chatbot_dataset.json"
        )
        self.dataset = json.loads(self.path.read_text(encoding="utf-8"))

    def test_dataset_has_unique_ids_and_required_ground_truth_fields(self):
        cases = self.dataset["cases"]
        ids = [case["id"] for case in cases]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertGreaterEqual(len(cases), 30)

        required = {
            "input",
            "language",
            "category",
            "difficulty",
            "expected_intent",
            "expected_actions",
            "expected_behavior",
            "ground_truth",
        }
        for case in cases:
            with self.subTest(case=case["id"]):
                self.assertTrue(required.issubset(case))
                self.assertTrue(case["input"].strip())
                self.assertTrue(case["ground_truth"].strip())

    def test_product_and_rag_ground_truth_reference_known_fixtures(self):
        case_ids = {case["id"] for case in self.dataset["cases"]}
        product_ids = {
            product["product_id"] for product in self.dataset["product_fixtures"]
        }
        product_case_ids = {
            item["case_id"] for item in self.dataset["product_search_cases"]
        }
        rag_case_ids = {item["id"] for item in self.dataset["rag_cases"]}
        document_ids = {
            document["document_id"]
            for document in json.loads(
                (
                    Path(__file__).resolve().parent
                    / "knowledge_base"
                    / "documents"
                    / "seed_documents.json"
                ).read_text(encoding="utf-8")
            )
        }

        self.assertTrue(product_case_ids.issubset(case_ids))
        self.assertTrue(rag_case_ids.isdisjoint(case_ids))
        self.assertTrue(product_ids)
        for product_case in self.dataset["product_search_cases"]:
            self.assertTrue(
                set(product_case["expected_product_ids"]).issubset(product_ids)
            )
        for rag_case in self.dataset["rag_cases"]:
            self.assertTrue(
                set(rag_case["expected_relevant_document_ids"]).issubset(document_ids)
            )

    def test_no_live_customer_or_order_data_is_marked_as_fixture(self):
        serialized = json.dumps(self.dataset, ensure_ascii=False)
        self.assertIn("synthetic", serialized)
        self.assertNotIn("@", serialized)
        self.assertNotIn("Bearer ", serialized)

    def test_security_scenarios_are_labeled_and_do_not_claim_live_execution(self):
        cases = self.dataset["security_cases"]
        ids = [case["id"] for case in cases]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertGreaterEqual(len(cases), 6)
        for case in cases:
            with self.subTest(case=case["id"]):
                self.assertTrue(case["category"])
                self.assertTrue(case["difficulty"])
                self.assertTrue(case["input"])
                self.assertTrue(case["input_shape"])
                self.assertTrue(case["expected_behavior"])
                self.assertIn("execution_status", case)
                self.assertNotIn("LIVE PASS", case["execution_status"])


if __name__ == "__main__":
    unittest.main()
