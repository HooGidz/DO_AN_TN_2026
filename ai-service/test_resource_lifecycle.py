import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

from tools import qdrant_search


class QdrantResourceLifecycleTests(unittest.TestCase):
    def test_shutdown_closes_client_and_releases_cached_resources(self):
        client = Mock()
        embedder = object()
        settings = object()

        with patch.object(qdrant_search, "_client", client), patch.object(
            qdrant_search,
            "_embedder",
            embedder,
        ), patch.object(
            qdrant_search,
            "_resource_settings",
            settings,
        ), patch.object(
            qdrant_search,
            "_validated_collections",
            {"collection"},
        ):
            qdrant_search.close_qdrant_client()

            client.close.assert_called_once()
            self.assertIsNone(qdrant_search._client)
            self.assertIsNone(qdrant_search._embedder)
            self.assertIsNone(qdrant_search._resource_settings)
            self.assertEqual(qdrant_search._validated_collections, set())

    def test_failed_embedder_initialization_closes_new_qdrant_client(self):
        client = Mock()
        settings = SimpleNamespace(
            url="http://127.0.0.1:6333",
            collection="test_collection",
            embedding_model="test-model",
            timeout_seconds=5,
            environment="test",
            api_key=None,
        )

        with patch.object(qdrant_search, "_client", None), patch.object(
            qdrant_search,
            "_embedder",
            None,
        ), patch.object(
            qdrant_search,
            "_resource_settings",
            None,
        ), patch(
            "qdrant_client.QdrantClient",
            return_value=client,
        ), patch.object(
            qdrant_search,
            "create_embedder",
            side_effect=RuntimeError("embedder failure"),
        ):
            with self.assertRaisesRegex(RuntimeError, "embedder failure"):
                qdrant_search._get_qdrant_resources(settings)

        client.close.assert_called_once()


if __name__ == "__main__":
    unittest.main()
