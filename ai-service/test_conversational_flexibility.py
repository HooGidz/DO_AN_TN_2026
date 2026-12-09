import asyncio
from unittest.mock import AsyncMock, patch

from agents.action_plan import confidence_allows_actions
from agents.intent_classifier import IntentClassifier
from agents.orchestrator import Orchestrator
from tools.backend_client import _resolve_category_filter
from tools.backend_client import search_services
from agents.response_generator import ResponseGenerator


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


def test_moisturizer_button_query_plans_recommendations():
    message = 'Gợi ý sản phẩm kem dưỡng ẩm cho da dầu'
    classifier = IntentClassifier()
    with patch('agents.intent_classifier._llm_fallback_intent', new=AsyncMock(return_value={'intent': 'UNKNOWN', 'confidence': 0.0})):
        result = asyncio.run(classifier.run(message))
    plan = Orchestrator().orchestrate(result, message)
    action = plan['actions'][0]
    assert action['action_type'] == 'recommend_products'
    assert action['arguments']['skin_type'] == 'da dầu'
    assert action['arguments']['product_category'] == 'kem dưỡng'


def test_moisturizer_matches_backend_category():
    categories = [
        {'Category_ID': 3, 'CategoryName': 'Dưỡng Ẩm', 'alias': 'duong-am'},
        {'Category_ID': 30, 'CategoryName': 'Kem / Gel / Dầu Dưỡng', 'alias': 'kem-gel-dau-duong'},
    ]
    result = _resolve_category_filter('kem dưỡng', categories)
    assert result == {'value': 'kem-gel-dau-duong', 'name': 'Kem / Gel / Dầu Dưỡng'}


def test_acne_sunscreen_and_moisturizer_question_requests_skincare_advice():
    message = 'Da mụn có dùng kem chống nắng và dưỡng ẩm được không?'
    with patch('agents.intent_classifier._llm_fallback_intent', new=AsyncMock(return_value={'intent': 'UNKNOWN', 'confidence': 0.0})):
        result = asyncio.run(IntentClassifier().run(message))
    plan = Orchestrator().orchestrate(result, message)
    assert result.intent == 'SKINCARE.ADVICE'
    assert [action['action_type'] for action in plan['actions']] == ['search_skincare_knowledge']


def test_product_name_after_detail_prompt_routes_to_detail():
    message = "Kem Dưỡng L'Oreal Sáng Mịn Mờ Thâm Nám Ban Ngày 50ml"
    history = [{'role': 'assistant', 'content': 'Bạn cho mình biết tên sản phẩm muốn xem chi tiết nhé.'}]
    with patch('agents.intent_classifier._llm_fallback_intent', new=AsyncMock(return_value={'intent': 'UNKNOWN', 'confidence': 0.0})):
        result = asyncio.run(IntentClassifier().run({'message': message, 'history': history}))
    plan = Orchestrator().orchestrate(result, message, history=history)
    assert not plan['requires_clarification']
    assert plan['actions'][0]['action_type'] == 'get_product_detail'
    assert '50ml' in plan['actions'][0]['arguments']['query']


def test_shop_availability_questions_search_category_without_sale_word():
    classifier = IntentClassifier()
    for category in ('dầu gội', 'kem chống nắng'):
        message = f'shop có bán {category} không'
        with patch('agents.intent_classifier._llm_fallback_intent', new=AsyncMock(return_value={'intent': 'UNKNOWN', 'confidence': 0.0})):
            result = asyncio.run(classifier.run(message))
        plan = Orchestrator().orchestrate(result, message)
        criteria = plan['actions'][0]['arguments']['criteria']
        assert criteria['product_category'] == category
        assert 'search_text' not in criteria


def test_service_questions_route_to_service_search():
    for message in ('Tìm dịch vụ chăm sóc da', 'Shop có dịch vụ trị mụn không?'):
        with patch('agents.intent_classifier._llm_fallback_intent', new=AsyncMock(return_value={'intent': 'UNKNOWN', 'confidence': 0.0})):
            result = asyncio.run(IntentClassifier().run(message))
        plan = Orchestrator().orchestrate(result, message)
        assert [action['action_type'] for action in plan['actions']] == ['search_services']


def test_service_search_general_and_specific():
    services = [{'servicename': 'Điều trị mụn', 'description': 'soi da trước khi thực hiện'}]
    with patch('tools.backend_client._search_resource', return_value=services):
        assert search_services('Shop có dịch vụ gì?') == services
        assert search_services('Có dịch vụ soi da không?') == []


def test_detail_links_use_only_backend_alias():
    assert ResponseGenerator._detail_link('Kem dưỡng', {'alias': 'kem-duong'}) == '[**Kem dưỡng**](/products/kem-duong)'
    assert ResponseGenerator._detail_link('Trị mụn', {'alias': 'tri-mun'}, True) == '[**Trị mụn**](/user/clinic-services/tri-mun)'
    assert ResponseGenerator._detail_link('Kem dưỡng', {'alias': '../other'}) == '**Kem dưỡng**'
