import asyncio
from unittest.mock import AsyncMock, patch

from agents.action_plan import confidence_allows_actions
from agents.intent_classifier import IntentClassifier
from agents.orchestrator import Orchestrator


def test_heuristic_survives_unavailable_llm():
    classifier = IntentClassifier()
    with patch.object(classifier, '_score_intents', return_value={'PRODUCT.SEARCH': 1.0, 'FAQ.SHIPPING': 0.8}), patch('agents.intent_classifier._llm_fallback_intent', new=AsyncMock(return_value={'intent': 'UNKNOWN', 'confidence': 0.0})):
        result = asyncio.run(classifier.run('tìm sản phẩm và giao hàng'))
    assert result.intent == 'PRODUCT.SEARCH'


def test_low_valid_confidence_does_not_block_read_actions():
    assert confidence_allows_actions(0.2)
    assert not confidence_allows_actions(float('nan'))
    assert not confidence_allows_actions('0.2')


def test_slightly_oily_skin_can_be_used_for_recommendations():
    classifier = IntentClassifier()
    with patch('agents.intent_classifier._llm_fallback_intent', new=AsyncMock(return_value={'intent': 'UNKNOWN', 'confidence': 0.0})):
        result = asyncio.run(classifier.run('Da tôi hơi dầu, nên dùng loại nào?'))
    plan = Orchestrator().orchestrate(result, 'Da tôi hơi dầu, nên dùng loại nào?')
    assert result.entities['skin_type'] == 'da dầu'
    assert plan['actions'][0]['action_type'] == 'recommend_products'
