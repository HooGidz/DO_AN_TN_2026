import math
from numbers import Real

from agents.intent_classifier import MIN_LLM_CONFIDENCE

MAX_ACTIONS_PER_REQUEST = 2

ACTION_TYPES = {
    "search_products": {
        "tool_name": "search_catalog",
        "source_intents": frozenset(
            {"PRODUCT.SEARCH", "PRODUCT_SEARCH"}
        ),
    },
    "recommend_products": {
        "tool_name": "recommend_products",
        "source_intents": frozenset(
            {"PRODUCT.RECOMMEND", "PRODUCT_RECOMMEND"}
        ),
    },
    "search_services": {
        "tool_name": "search_services",
        "source_intents": frozenset({"CLINIC.SERVICE", "CLINIC_SERVICE"}),
    },
    "get_order": {
        "tool_name": "get_order",
        "source_intents": frozenset({"ORDER.TRACK", "ORDER_TRACK"}),
    },
    "get_product_detail": {
        "tool_name": "get_product_detail",
        "source_intents": frozenset({"PRODUCT.DETAIL", "PRODUCT_DETAIL"}),
    },
    "search_skincare_knowledge": {
        "tool_name": "search_skincare_knowledge",
        "source_intents": frozenset(
            {"SKINCARE.ADVICE", "SKINCARE.ROUTINE", "SKINCARE.CONCERN"}
        ),
    },
}

INTENT_ACTIONS = {
    intent: action_type
    for action_type, action_spec in ACTION_TYPES.items()
    for intent in action_spec["source_intents"]
}


def normalize_confidence(value):
    if isinstance(value, bool) or not isinstance(value, Real):
        return None
    try:
        confidence = float(value)
    except OverflowError:
        return None
    if not math.isfinite(confidence) or not 0 <= confidence <= 1:
        return None
    return confidence


def confidence_allows_actions(value) -> bool:
    confidence = normalize_confidence(value)
    return confidence is not None


def normalize_product_identifier(value):
    if not isinstance(value, str):
        return None
    identifier = value.strip()
    if (
        not identifier
        or len(identifier) > 200
        or any(ord(char) < 32 or char in "/\\?#" for char in identifier)
    ):
        return None
    return identifier
