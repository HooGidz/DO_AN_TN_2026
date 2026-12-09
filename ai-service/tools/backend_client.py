import html
import os
import re
import time
import unicodedata
from decimal import Decimal, InvalidOperation
from difflib import SequenceMatcher
from pathlib import Path
from urllib.parse import quote
import requests
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")
BACKEND_URL = os.getenv("BACKEND_URL", "http://localhost:5000")


class InvalidBackendResponseError(ValueError):
    pass


class ProductSearchTooBroadError(ValueError):
    pass


class RecommendationSearchTooBroadError(ValueError):
    pass


class UnsupportedRecommendationFilterError(ValueError):
    pass


class UnsupportedCatalogFilterError(ValueError):
    pass


PRODUCT_DETAIL_SEARCH_PAGE_SIZE = 100
PRODUCT_DETAIL_SEARCH_MAX_ITEMS = 5000
RECOMMENDATION_PAGE_SIZE = 100
RECOMMENDATION_MAX_PAGES = 3


PRODUCT_TYPE_ALIASES = {
    "kem chống nắng": ("kem chống nắng", "sữa chống nắng", "sunscreen", "sun cream"),
    "sữa rửa mặt": ("sữa rửa mặt", "srm", "gel rửa mặt", "foam rửa mặt", "cleanser"),
    "nước tẩy trang": ("nước tẩy trang", "tẩy trang", "micellar", "cleansing water"),
    "tẩy tế bào chết": ("tẩy tế bào chết", "tẩy da chết", "exfoliant", "peeling"),
    "kem dưỡng": ("kem dưỡng", "kem dưỡng ẩm", "dưỡng ẩm", "moisturizer"),
    "mặt nạ": ("mặt nạ", "mask"),
    "toner": ("toner", "nước hoa hồng"),
    "serum": ("serum", "tinh chất", "essence"),
    "dầu gội": ("dầu gội", "shampoo"),
    "dầu xả": ("dầu xả", "conditioner"),
    "sữa tắm": ("sữa tắm", "body wash", "shower gel"),
    "xịt khoáng": ("xịt khoáng", "face mist"),
    "kem trị mụn": ("kem trị mụn", "gel trị mụn", "thuốc chấm mụn"),
}
PRODUCT_TYPES = tuple(PRODUCT_TYPE_ALIASES)

ATTRIBUTE_ALIASES = {
    "mụn ẩn": ("mụn ẩn", "mụn dưới da"),
    "mụn đầu đen": ("mụn đầu đen", "đầu đen"),
    "mụn viêm": ("mụn viêm", "mụn sưng", "mụn đỏ"),
    "acne": ("acne", "breakout", "mụn"),
    "acne scars": ("acne scars", "dark spots", "post acne marks", "thâm mụn"),
    "da dầu": ("da dầu", "da nhờn", "dầu nhờn", "kiềm dầu", "oil control", "oily skin"),
    "da khô": ("da khô", "khô căng", "thiếu ẩm", "dry skin", "dry"),
    "da nhạy cảm": ("da nhạy cảm", "da dễ kích ứng", "sensitive skin", "sensitive"),
    "da hỗn hợp": (
        "da hỗn hợp",
        "hỗn hợp thiên dầu",
        "hỗn hợp thiên khô",
        "combination skin",
        "combination",
    ),
    "da thường": ("da thường", "normal skin", "normal"),
    "thâm mụn": ("thâm mụn", "thâm sau mụn", "vết thâm"),
    "thâm": ("thâm", "thâm mụn", "thâm sau mụn", "vết thâm", "acne scars", "dark spots"),
    "tàn nhang": ("tàn nhang", "freckles"),
    "nám": ("nám", "nám da", "đốm nâu", "melasma", "hyperpigmentation"),
    "nám da": ("nám da", "nám", "đốm nâu", "melasma", "hyperpigmentation"),
    "melasma": ("melasma", "hyperpigmentation", "freckles", "nám", "tàn nhang"),
    "lão hóa": ("lão hóa", "chống nhăn", "nếp nhăn", "aging", "wrinkles"),
    "aging": ("aging", "wrinkles", "aging skin", "lão hóa"),
    "lỗ chân lông": ("lỗ chân lông", "se khít lỗ chân lông", "large pores", "pores"),
    "large pores": ("large pores", "pores", "lỗ chân lông"),
    "mất nước": ("mất nước", "thiếu nước", "dehydrated", "dehydrated skin", "dehydration"),
    "dehydrated skin": ("dehydrated skin", "dehydration", "mất nước", "thiếu nước"),
    "phục hồi": ("phục hồi", "tổn thương", "hàng rào bảo vệ da"),
    "redness": ("redness", "irritation", "đỏ rát", "đỏ da"),
    "đỏ rát": ("đỏ rát", "đỏ da", "redness", "irritation"),
    "sáng da": ("sáng da", "trắng da", "đều màu da"),
    "niacinamide": ("niacinamide", "nicotinamide"),
    "salicylic acid": ("salicylic acid", "bha"),
    "retinol": ("retinol", "retinal"),
    "aha": ("aha", "glycolic acid", "lactic acid"),
    "vitamin c": ("vitamin c", "ascorbic acid"),
    "panthenol": ("panthenol", "vitamin b5", "b5"),
    "ceramide": ("ceramide", "ceramides"),
    "hyaluronic acid": ("hyaluronic acid", "hyaluronate"),
    "alcohol": ("cồn", "alcohol", "ethanol", "alcohol denat"),
    "fragrance": ("hương liệu", "fragrance", "perfume"),
    "cấp ẩm": ("cấp ẩm", "dưỡng ẩm", "giữ ẩm", "hydration"),
    "hydration": ("hydration", "moisturizing", "moisturising", "hydrating", "cấp ẩm", "dưỡng ẩm"),
    "làm sáng": ("làm sáng", "sáng da", "đều màu", "brightening"),
    "brightening": ("brightening", "even tone", "làm sáng", "sáng da", "đều màu"),
    "kiềm dầu": ("kiềm dầu", "giảm dầu", "oil control"),
    "oil control": ("oil control", "reduce oil", "kiềm dầu", "giảm dầu"),
    "repair": ("repair", "barrier repair", "phục hồi"),
    "chống lão hóa": ("chống lão hóa", "chống nhăn", "anti-aging", "anti aging"),
    "anti-aging": ("anti-aging", "anti aging", "anti-wrinkle", "chống lão hóa", "chống nhăn"),
    "nâng tone": ("nâng tone", "tone-up", "tone up"),
    "mụn": ("mụn", "acne", "breakout"),
}
ATTRIBUTE_PHRASES = tuple(ATTRIBUTE_ALIASES)
SEARCH_PHRASES = tuple(
    alias
    for aliases in PRODUCT_TYPE_ALIASES.values()
    for alias in aliases
) + tuple(
    alias
    for aliases in ATTRIBUTE_ALIASES.values()
    for alias in aliases
)
STOP_WORDS = {
    "tôi", "mình", "muốn", "cần", "tìm", "hỏi", "cho", "xin", "về",
    "sản", "phẩm", "dịch", "vụ", "nào", "là", "bị", "bạn", "giúp",
    "với", "có", "không", "được", "tư", "vấn", "như", "thế", "nào",
}
SERVICE_HINTS = (
    "dịch vụ", "đặt lịch", "khám", "soi da", "clinic", "bác sĩ",
)

def extract_search_keywords(message: str) -> list[str]:
    normalized = " ".join((message or "").lower().split())
    phrases = [phrase for phrase in SEARCH_PHRASES if phrase in normalized]
    words = re.findall(r"[^\W\d_]+", normalized, flags=re.UNICODE)
    keywords = phrases + [
        word for word in words
        if len(word) > 2 and word not in STOP_WORDS
    ]
    return list(dict.fromkeys(keywords))[:6]

def parse_product_query(message: str) -> tuple[str | None, list[str]]:
    normalized = " ".join((message or "").lower().split())
    matched_type = next(
        (
            (product_type, alias)
            for product_type, aliases in PRODUCT_TYPE_ALIASES.items()
            for alias in aliases
            if alias in normalized
        ),
        None,
    )
    product_type = matched_type[0] if matched_type else None
    attributes = [
        attribute
        for attribute, aliases in ATTRIBUTE_ALIASES.items()
        if any(alias in normalized for alias in aliases)
    ]
    return product_type, list(dict.fromkeys(attributes))

def _items_from_response(data):
    if isinstance(data, list):
        return data
    if isinstance(data, dict):
        for key in ("data", "products", "services"):
            if isinstance(data.get(key), list):
                return data[key]
    return []

def _item_search_text(item: dict) -> str:
    return " ".join(
        str(item.get(key, ""))
        for key in (
            "name", "title", "englishname", "category", "categoryname",
            "CategoryName", "categorynames", "brandname", "Brands",
            "description", "subtitle", "ingredients", "productfunction",
            "usageguide", "skintype", "skin_type", "skinType",
        )
    ).lower()


def _attribute_match_score(item: dict, attribute: str) -> int:
    aliases = ATTRIBUTE_ALIASES[attribute]
    skin_type_text = " ".join(
        str(item.get(key, ""))
        for key in ("skintype", "skin_type", "skinType")
    ).lower()
    if any(alias in skin_type_text for alias in aliases):
        return 2
    return int(any(alias in _item_search_text(item) for alias in aliases))


def _request_with_retry(
    url: str,
    params: dict = None,
    max_retries: int = 3,
    timeout: int = 5,
    headers: dict | None = None,
):
    if max_retries < 0:
        raise ValueError("max_retries cannot be negative")
    max_retries = min(max_retries, 3)
    max_attempts = max_retries + 1

    backoff_seconds = 1
    for attempt in range(max_attempts):
        try:
            response = requests.get(
                url,
                params=params,
                timeout=timeout,
                headers=headers,
            )
            return response
        except (requests.Timeout, requests.ConnectionError) as exc:
            current_attempt = attempt + 1
            print(
                f"[BackendClient Warning] Attempt {current_attempt}/{max_attempts} "
                f"failed ({type(exc).__name__})"
            )
            if current_attempt == max_attempts:
                print(
                    f"[BackendClient Error] All {max_attempts} attempts failed "
                    f"({type(exc).__name__})"
                )
                raise
            time.sleep(backoff_seconds)
            backoff_seconds *= 2
    return None

def _search_resource(resource: str, keyword: str) -> list:
    response = _request_with_retry(
        f"{BACKEND_URL}/api/{resource}",
        params={"search": keyword},
    )
    if response.status_code == 200:
        return _items_from_response(response.json())
    response.raise_for_status()
    return []

def _legacy_search_catalog(message: str) -> dict:
    product_type, attributes = parse_product_query(message)

    # A product type is a hard constraint. Never broaden this search to
    # attributes or services, otherwise an unrelated item can be returned.
    if product_type:
        candidates = []
        for alias in PRODUCT_TYPE_ALIASES[product_type]:
            for item in _search_resource("products", alias):
                if item not in candidates:
                    candidates.append(item)
        candidates = [
            item for item in candidates
            if any(
                all(term in _item_search_text(item) for term in alias.split())
                for alias in PRODUCT_TYPE_ALIASES[product_type]
            )
        ]
        candidates.sort(
            key=lambda item: sum(
                _attribute_match_score(item, attribute) for attribute in attributes
            ),
            reverse=True,
        )
        return {
            "items": candidates[:10],
            "product_type": product_type,
            "attributes": attributes,
        }

    keywords = extract_search_keywords(message)
    resources = ["products"]
    if any(hint in message.lower() for hint in SERVICE_HINTS):
        resources.append("services")

    results = []
    for keyword in keywords:
        for resource in resources:
            for item in _search_resource(resource, keyword):
                if item not in results:
                    results.append(item)
    return {"items": results[:10], "product_type": None, "attributes": []}


def search_catalog(message: str, criteria: dict | None = None) -> dict:
    if criteria is None:
        return _legacy_search_catalog(message)
    return _search_catalog_with_criteria(message, criteria)


def search_items_from_backend(message: str):
    return search_catalog(message)["items"]


def search_services(message: str) -> list:
    service_stop_words = {
        "shop", "cửa", "hàng", "bán", "cung", "cấp", "dịch", "vụ", "tìm",
        "kiếm", "có", "không", "nào", "gì", "cho", "mình", "tôi", "bạn",
        "chăm", "sóc", "da", "điều", "trị", "liệu", "trình", "giá", "bao",
        "nhiêu", "muốn", "xem", "khám", "đặt", "lịch", "clinic", "spa",
    }
    keywords = [
        word for word in re.findall(r"[^\W\d_]+", (message or "").lower())
        if word not in service_stop_words and len(word) > 1
    ]
    if not keywords:
        return _search_resource("services", "")[:10]
    results = []
    for keyword in dict.fromkeys(keywords[:6]):
        for item in _search_resource("services", keyword):
            searchable = _fold_search_text(" ".join(str(item.get(field) or "") for field in ("servicename", "subtitle")))
            if all(_fold_search_text(word) in searchable for word in keywords) and item not in results:
                results.append(item)
    return results[:10]


def search_products(query: str):
    return search_items_from_backend(query)


def _recommendation_json_response(response, endpoint: str):
    if response is None:
        raise InvalidBackendResponseError(
            f"Recommendation endpoint {endpoint} returned no response"
        )
    response.raise_for_status()
    try:
        return response.json()
    except ValueError as exc:
        raise InvalidBackendResponseError(
            f"Recommendation endpoint {endpoint} returned invalid JSON"
        ) from exc


def _recommendation_filter_options():
    endpoint = f"{BACKEND_URL}/api/products/filters"
    payload = _recommendation_json_response(
        _request_with_retry(endpoint),
        "/api/products/filters",
    )
    if (
        not isinstance(payload, dict)
        or payload.get("success") is not True
        or not isinstance(payload.get("data"), dict)
        or not isinstance(payload["data"].get("categories"), list)
        or not isinstance(payload["data"].get("brands"), list)
        or any(
            not isinstance(item, dict)
            for item in payload["data"]["categories"] + payload["data"]["brands"]
        )
    ):
        raise InvalidBackendResponseError(
            "Product filter options returned an invalid response"
        )
    return payload["data"]["categories"], payload["data"]["brands"]


def _recommendation_skin_type_options():
    endpoint = f"{BACKEND_URL}/api/products/skintypes"
    payload = _recommendation_json_response(
        _request_with_retry(endpoint),
        "/api/products/skintypes",
    )
    if (
        not isinstance(payload, dict)
        or payload.get("success") is not True
        or not isinstance(payload.get("data"), list)
        or any(not isinstance(item, dict) for item in payload["data"])
    ):
        raise InvalidBackendResponseError(
            "Product skin-type options returned an invalid response"
        )
    return payload["data"]


def _normalize_recommendation_label(value) -> str:
    if not isinstance(value, str):
        return ""
    normalized = _fold_search_text(value)
    return re.sub(r"[^a-z0-9]+", " ", normalized).strip()


def _deduplicate_options(options: list[dict], id_field: str):
    unique = {}
    for option in options:
        identifier = option.get(id_field)
        key = str(identifier) if identifier is not None else repr(sorted(option.items()))
        unique[key] = option
    return list(unique.values())


def _resolve_category_filter(requested: str, categories: list[dict]):
    requested_label = _normalize_recommendation_label(requested)
    if not requested_label:
        return None
    if requested_label in {"kem duong", "kem duong am", "moisturizer"}:
        requested_label = "kem gel dau duong"

    def labels(option):
        return [
            _normalize_recommendation_label(option.get(field))
            for field in ("categoryname", "CategoryName", "alias")
            if isinstance(option.get(field), str) and option.get(field).strip()
        ]

    exact = [
        option
        for option in categories
        if requested_label in labels(option)
    ]
    matches = _deduplicate_options(exact, "Category_ID")
    if not matches:
        matches = _deduplicate_options(
            [
                option
                for option in categories
                if any(
                    f" {requested_label} " in f" {label} "
                    for label in labels(option)
                )
            ],
            "Category_ID",
        )
    if len(matches) != 1:
        return None
    option = matches[0]
    for field in ("alias", "categoryname", "CategoryName", "category_id", "Category_ID"):
        value = option.get(field)
        if isinstance(value, (str, int)) and not isinstance(value, bool):
            if str(value).strip():
                return {
                    "value": str(value).strip(),
                    "name": str(option.get("categoryname") or option.get("CategoryName") or value).strip(),
                }
    return None


def _resolve_brand_preference(requested: str, brands: list[dict]):
    resolved = _resolve_catalog_brand(requested, brands)
    return resolved["name"] if resolved else None


def _skin_type_components(value: str):
    return [
        _normalize_recommendation_label(part)
        for part in re.split(r"[/,;|]", value)
        if part.strip()
    ]


def _resolve_skin_type_preference(requested: str, options: list[dict]):
    requested_label = _normalize_recommendation_label(requested)
    matches = [
        item["skintype"].strip()
        for item in options
        if isinstance(item.get("skintype"), str)
        and (
            requested_label
            == _normalize_recommendation_label(item["skintype"])
            or requested_label in _skin_type_components(item["skintype"])
        )
    ]
    unique_matches = list(dict.fromkeys(matches))
    return unique_matches[0] if len(unique_matches) == 1 else None


def _recommendation_price(product: dict):
    value = product.get("pricesale")
    if value is None or value == "":
        value = product.get("price")
    if isinstance(value, bool) or value is None or value == "":
        return None
    try:
        amount = Decimal(str(value))
    except (InvalidOperation, ValueError):
        return None
    return amount if amount.is_finite() and amount >= 0 else None


def _fetch_recommendation_page(params: dict, page: int):
    request_params = dict(params)
    request_params.update(
        {
            "page": page,
            "limit": RECOMMENDATION_PAGE_SIZE,
        }
    )
    endpoint = f"{BACKEND_URL}/api/products"
    payload = _recommendation_json_response(
        _request_with_retry(endpoint, params=request_params),
        "/api/products",
    )
    if (
        not isinstance(payload, dict)
        or payload.get("success") is not True
        or not isinstance(payload.get("data"), list)
        or isinstance(payload.get("total"), bool)
        or not isinstance(payload.get("total"), int)
        or payload["total"] < 0
        or any(not isinstance(item, dict) for item in payload["data"])
    ):
        raise InvalidBackendResponseError(
            "Product recommendation search returned an invalid response"
        )
    return payload["data"], payload["total"]


def _fetch_recommendation_products(params: dict):
    products, total = _fetch_recommendation_page(params, 1)
    if total > RECOMMENDATION_PAGE_SIZE * RECOMMENDATION_MAX_PAGES:
        raise RecommendationSearchTooBroadError(
            "Product recommendation exceeded its safe pagination limit"
        )
    if len(products) > total:
        raise InvalidBackendResponseError(
            "Product recommendation page contains more items than its total"
        )
    page_count = (total + RECOMMENDATION_PAGE_SIZE - 1) // RECOMMENDATION_PAGE_SIZE
    for page in range(2, page_count + 1):
        page_products, page_total = _fetch_recommendation_page(params, page)
        if page_total != total:
            raise InvalidBackendResponseError(
                "Product recommendation total changed during pagination"
            )
        products.extend(page_products)
    if len(products) != total:
        raise InvalidBackendResponseError(
            "Product recommendation returned incomplete pagination"
        )

    product_ids = []
    for product in products:
        product_id = product.get("product_id")
        if isinstance(product_id, bool) or not isinstance(product_id, (str, int)):
            raise InvalidBackendResponseError(
                "Product recommendation item is missing its identifier"
            )
        product_ids.append(str(product_id))
        if not isinstance(product.get("name"), str) or not product["name"].strip():
            raise InvalidBackendResponseError(
                "Product recommendation item is missing its name"
            )
    if len(set(product_ids)) != total:
        raise InvalidBackendResponseError(
            "Product recommendation pagination returned duplicate products"
        )
    return products, total


_CATALOG_CRITERIA_FIELDS = {
    "product_category",
    "brand",
    "skin_type",
    "min_price",
    "max_price",
    "ingredients",
    "product_functions",
    "skin_concerns",
    "excluded_ingredients",
    "excluded_product_functions",
    "search_text",
}
_CATALOG_LIST_FIELDS = {
    "ingredients",
    "product_functions",
    "skin_concerns",
    "excluded_ingredients",
    "excluded_product_functions",
}
_CATALOG_SEARCH_STOP_WORDS = {
    "a", "anh", "ban", "bao", "co", "cua", "de", "duoi", "em",
    "gi", "giup", "hang", "hoi", "la", "loai", "minh", "mua", "muon",
    "nao", "nhe", "pham", "san", "shop", "tim", "toi", "tren", "tu",
    "va", "ve", "voi", "xin", "y", "gia", "khoang", "ngan", "sach",
    "vnd", "dong", "k", "nghin", "ngan", "duoc", "khong", "cho",
    "my", "please", "find", "search", "product", "products", "have",
    "any", "do", "you", "the", "a", "an", "for", "with", "of", "and",
    "cheaper", "under", "below", "above", "from", "to", "at", "least",
    "most", "price", "budget",
}


def _validate_catalog_criteria(criteria: dict) -> dict:
    if not isinstance(criteria, dict) or set(criteria) - _CATALOG_CRITERIA_FIELDS:
        raise ValueError("Invalid product search criteria")

    validated = {}
    for field in ("product_category", "brand", "skin_type", "search_text"):
        value = criteria.get(field)
        if value is None:
            continue
        max_length = 160 if field == "search_text" else 100
        if (
            not isinstance(value, str)
            or not value.strip()
            or len(value.strip()) > max_length
            or any(ord(char) < 32 for char in value)
        ):
            raise ValueError(f"Invalid product search {field}")
        validated[field] = value.strip()

    for field in ("min_price", "max_price"):
        value = criteria.get(field)
        if value is None:
            continue
        try:
            amount = Decimal(str(value))
        except (InvalidOperation, ValueError):
            raise ValueError("Invalid product search price") from None
        if isinstance(value, bool) or not amount.is_finite() or amount < 0:
            raise ValueError("Invalid product search price")
        validated[field] = amount
    if (
        validated.get("min_price") is not None
        and validated.get("max_price") is not None
        and validated["min_price"] > validated["max_price"]
    ):
        raise ValueError("Invalid product search price range")

    for field in _CATALOG_LIST_FIELDS:
        values = criteria.get(field)
        if values is None:
            continue
        if (
            not isinstance(values, list)
            or not values
            or len(values) > 8
            or any(
                not isinstance(value, str)
                or not value.strip()
                or len(value.strip()) > 100
                for value in values
            )
        ):
            raise ValueError(f"Invalid product search {field}")
        validated[field] = list(dict.fromkeys(value.strip() for value in values))
    return validated


def _catalog_search_text(message: str, criteria: dict) -> str:
    if criteria.get("search_text"):
        return criteria["search_text"]

    aliases = []
    for values in PRODUCT_TYPE_ALIASES.values():
        aliases.extend(values)
    for values in ATTRIBUTE_ALIASES.values():
        aliases.extend(values)
    for field in (
        "product_category",
        "brand",
        "skin_type",
        *_CATALOG_LIST_FIELDS,
    ):
        value = criteria.get(field)
        if isinstance(value, str):
            aliases.append(value)
        elif isinstance(value, list):
            aliases.extend(value)

    known_terms = set()
    for alias in aliases:
        known_terms.update(
            _normalize_recommendation_label(alias).split()
        )

    tokens = re.findall(
        r"[^\W\d_]+(?:[-'][^\W\d_]+)*|\d+(?:[.,]\d+)*",
        str(message or ""),
        flags=re.UNICODE,
    )
    remaining = []
    for token in tokens:
        normalized = _normalize_recommendation_label(token)
        normalized_parts = normalized.split()
        if (
            not normalized
            or normalized in known_terms
            or (normalized_parts and all(part in known_terms for part in normalized_parts))
            or normalized in _CATALOG_SEARCH_STOP_WORDS
            or any(char.isdigit() for char in token)
        ):
            continue
        remaining.append(token)
    return " ".join(remaining)[:160]


def _resolve_catalog_category(requested: str, categories: list[dict]):
    english_category_map = {
        "sunscreen": "kem chống nắng",
        "cleanser": "sữa rửa mặt",
        "moisturizer": "kem dưỡng",
        "tẩy trang": "nước tẩy trang",
        "makeup remover": "nước tẩy trang",
        "mask": "mặt nạ",
        "exfoliant": "tẩy tế bào chết",
    }
    mapped_category = english_category_map.get(requested.casefold(), requested)
    aliases = PRODUCT_TYPE_ALIASES.get(mapped_category.casefold(), (mapped_category,))
    requested_labels = {
        _normalize_recommendation_label(value)
        for value in (requested, mapped_category, *aliases)
        if isinstance(value, str) and value.strip()
    }

    matches = []
    for option in categories:
        option_labels = {
            _normalize_recommendation_label(value)
            for value in (
                option.get("categoryname") or option.get("CategoryName"),
                option.get("alias"),
            )
            if isinstance(value, str) and value.strip()
        }
        if requested_labels.intersection(option_labels):
            matches.append(option)
    unique_matches = {}
    for option in matches:
        identifier = option.get("category_id", option.get("Category_ID"))
        key = str(identifier) if identifier is not None else repr(sorted(option.items()))
        unique_matches[key] = option
    matches = list(unique_matches.values())
    if len(matches) != 1:
        return None

    option = matches[0]
    category_name = option.get("categoryname") or option.get("CategoryName")
    for value in (
        option.get("alias"),
        category_name,
        option.get("category_id", option.get("Category_ID")),
    ):
        if isinstance(value, (str, int)) and not isinstance(value, bool):
            if str(value).strip():
                return {
                    "value": str(value).strip(),
                    "name": str(category_name or value).strip(),
                }
    return None


def _known_product_type_aliases(value: str):
    requested_label = _normalize_recommendation_label(value)
    for product_type, aliases in PRODUCT_TYPE_ALIASES.items():
        if requested_label in {
            _normalize_recommendation_label(alias)
            for alias in (product_type, *aliases)
        }:
            return aliases
    return None


def _matches_known_product_type(product: dict, aliases: tuple[str, ...]) -> bool:
    searchable = _normalize_recommendation_label(
        " ".join(
            _catalog_field_text(product, field) or ""
            for field in ("name", "englishname")
        )
    )
    searchable_words = set(searchable.split())
    for alias in aliases:
        terms = _normalize_recommendation_label(alias).split()
        if terms and all(term in searchable_words for term in terms):
            return True
    return False


def _resolve_catalog_brand(requested: str, brands: list[dict]):
    requested_label = _normalize_recommendation_label(requested)
    matches = [
        option
        for option in brands
        if requested_label
        in {
            _normalize_recommendation_label(value)
            for value in (
                option.get("brandname") or option.get("BrandName"),
                option.get("alias"),
            )
            if isinstance(value, str) and value.strip()
        }
    ]
    unique_matches = {}
    for option in matches:
        identifier = option.get("brand_id", option.get("Brand_ID"))
        key = str(identifier) if identifier is not None else repr(sorted(option.items()))
        unique_matches[key] = option
    matches = list(unique_matches.values())
    if len(matches) != 1:
        return None

    option = matches[0]
    brand_name = option.get("brandname") or option.get("BrandName")
    alias = option.get("alias")
    value = alias or brand_name
    name = brand_name or alias
    if isinstance(value, str) and value.strip() and isinstance(name, str) and name.strip():
        return {"value": value.strip(), "name": name.strip()}
    return None


def _resolve_catalog_skin_type(requested: str, options: list[dict]):
    aliases = {
        "da dầu": ("da dầu", "da nhờn", "oily skin", "oily"),
        "da khô": ("da khô", "dry skin", "dry"),
        "da hỗn hợp": ("da hỗn hợp", "combination skin", "combination"),
        "da nhạy cảm": ("da nhạy cảm", "sensitive skin", "sensitive"),
        "da thường": ("da thường", "normal skin"),
    }
    requested_labels = {
        _normalize_recommendation_label(value)
        for value in (requested, *aliases.get(requested.casefold(), ()))
    }
    for canonical, values in aliases.items():
        if _normalize_recommendation_label(requested) in {
            _normalize_recommendation_label(value)
            for value in values
        }:
            requested_labels.update(
                _normalize_recommendation_label(value)
                for value in (canonical, *values)
            )
    exact_matches = [
        item["skintype"].strip()
        for item in options
        if isinstance(item.get("skintype"), str)
        and _normalize_recommendation_label(item["skintype"]) in requested_labels
    ]
    unique_exact_matches = list(dict.fromkeys(exact_matches))
    if unique_exact_matches:
        return unique_exact_matches[0] if len(unique_exact_matches) == 1 else None

    component_matches = [
        item["skintype"].strip()
        for item in options
        if isinstance(item.get("skintype"), str)
        and any(
            component in requested_labels
            for component in _skin_type_components(item["skintype"])
        )
    ]
    unique_component_matches = list(dict.fromkeys(component_matches))
    return (
        unique_component_matches[0]
        if len(unique_component_matches) == 1
        else None
    )


def _fetch_catalog_page(params: dict, page: int):
    request_params = dict(params)
    request_params.update(
        {
            "page": page,
            "limit": PRODUCT_DETAIL_SEARCH_PAGE_SIZE,
        }
    )
    endpoint = f"{BACKEND_URL}/api/products"
    payload = _recommendation_json_response(
        _request_with_retry(endpoint, params=request_params),
        "/api/products",
    )
    if (
        not isinstance(payload, dict)
        or payload.get("success") is not True
        or not isinstance(payload.get("data"), list)
        or isinstance(payload.get("total"), bool)
        or not isinstance(payload.get("total"), int)
        or payload["total"] < 0
        or any(not isinstance(item, dict) for item in payload["data"])
    ):
        raise InvalidBackendResponseError(
            "Product search returned an invalid response"
        )
    return payload["data"], payload["total"]


def _fetch_catalog_products(params: dict):
    products, total = _fetch_catalog_page(params, 1)
    if total > PRODUCT_DETAIL_SEARCH_MAX_ITEMS:
        raise ProductSearchTooBroadError(
            "Product search exceeded the safe pagination limit"
        )
    if len(products) > total:
        raise InvalidBackendResponseError(
            "Product search page contains more items than its total"
        )
    page_count = (total + PRODUCT_DETAIL_SEARCH_PAGE_SIZE - 1) // PRODUCT_DETAIL_SEARCH_PAGE_SIZE
    for page in range(2, page_count + 1):
        page_products, page_total = _fetch_catalog_page(params, page)
        if page_total != total:
            raise InvalidBackendResponseError(
                "Product search total changed during pagination"
            )
        products.extend(page_products)
    if len(products) != total:
        raise InvalidBackendResponseError(
            "Product search returned incomplete pagination"
        )

    identifiers = []
    for product in products:
        identifier = product.get("product_id")
        if isinstance(identifier, bool) or not isinstance(identifier, (str, int)):
            identifier = product.get("alias")
        if (
            isinstance(identifier, bool)
            or not isinstance(identifier, (str, int))
            or not str(identifier).strip()
        ):
            raise InvalidBackendResponseError(
                "Product search item is missing its identifier"
            )
        if not isinstance(product.get("name"), str) or not product["name"].strip():
            raise InvalidBackendResponseError(
                "Product search item is missing its name"
            )
        identifiers.append(str(identifier))
    if len(set(identifiers)) != total:
        raise InvalidBackendResponseError(
            "Product search returned duplicate products"
        )
    return products, total


def _catalog_field_text(product: dict, field: str) -> str | None:
    value = product.get(field)
    if isinstance(value, list):
        value = " ".join(str(item) for item in value if isinstance(item, str))
    if not isinstance(value, str) or not value.strip():
        return None
    value = html.unescape(value)
    return re.sub(r"\s+", " ", re.sub(r"<[^>]*>", " ", value)).strip()


def _catalog_term_aliases(term: str) -> tuple[str, ...]:
    return ATTRIBUTE_ALIASES.get(term.casefold(), (term,))


def _catalog_contains_term(text: str, term: str) -> bool:
    normalized_text = _normalize_recommendation_label(text)
    return any(
        f" {_normalize_recommendation_label(alias)} " in f" {normalized_text} "
        for alias in _catalog_term_aliases(term)
        if _normalize_recommendation_label(alias)
    )


def _catalog_filter_products(
    products: list[dict],
    criteria: dict,
    resolved_filters: dict | None = None,
):
    resolved_filters = resolved_filters or {}
    filtered = []
    unverified = 0
    for product in products:
        valid = True
        resolved_brand = resolved_filters.get("brand")
        if resolved_brand:
            brand = _catalog_field_text(
                {"brand": product.get("Brands") or product.get("brandname")},
                "brand",
            )
            if brand is None:
                unverified += 1
                valid = False
            elif _normalize_recommendation_label(brand) != _normalize_recommendation_label(
                resolved_brand
            ):
                valid = False
        resolved_skin_type = resolved_filters.get("skin_type")
        if valid and resolved_skin_type:
            skin_type = _catalog_field_text(product, "skintype")
            if skin_type is None:
                unverified += 1
                valid = False
            elif _normalize_recommendation_label(skin_type) != _normalize_recommendation_label(
                resolved_skin_type
            ):
                valid = False
        if not valid:
            continue

        price = _recommendation_price(product)
        if criteria.get("min_price") is not None and (
            price is None or price < criteria["min_price"]
        ):
            continue
        if criteria.get("max_price") is not None and (
            price is None or price > criteria["max_price"]
        ):
            continue

        for criteria_field, field, excluded in (
            ("ingredients", "ingredients", False),
            ("excluded_ingredients", "ingredients", True),
            ("product_functions", "productfunction", False),
            ("excluded_product_functions", "productfunction", True),
        ):
            terms = criteria.get(criteria_field, [])
            if not terms:
                continue
            text = _catalog_field_text(product, field)
            if text is None:
                unverified += 1
                valid = False
                break
            if excluded:
                valid = not any(
                    _catalog_contains_term(text, term) for term in terms
                )
            else:
                valid = all(_catalog_contains_term(text, term) for term in terms)
            if not valid:
                break

        if valid and criteria.get("skin_concerns"):
            concern_text = " ".join(
                _catalog_field_text(product, field) or ""
                for field in ("productfunction", "description", "usageguide")
            )
            if not concern_text.strip():
                unverified += 1
                valid = False
            else:
                valid = all(
                    _catalog_contains_term(concern_text, term)
                    for term in criteria["skin_concerns"]
                )
        if valid:
            filtered.append(product)
    return filtered, unverified


def _catalog_name_score(product: dict, search_text: str) -> float:
    query = _normalize_recommendation_label(search_text)
    if not query:
        return 0.0
    searchable = " ".join(
        _catalog_field_text(product, field) or ""
        for field in ("name", "alias", "sku", "barcode", "Brands", "brandname")
    )
    normalized = _normalize_recommendation_label(searchable)
    if query in normalized:
        return 1.0
    query_words = query.split()
    searchable_words = normalized.split()
    if all(word in searchable_words for word in query_words):
        return 0.92
    word_scores = [
        max(
            (SequenceMatcher(None, word, candidate).ratio() for candidate in searchable_words),
            default=0.0,
        )
        for word in query_words
    ]
    return min(word_scores, default=0.0)


def _safe_catalog_product(product: dict) -> dict:
    fields = (
        "product_id",
        "alias",
        "name",
        "Brands",
        "brandname",
        "price",
        "pricesale",
        "size",
        "unit",
        "skintype",
        "ingredients",
        "productfunction",
        "description",
        "usageguide",
        "origin",
        "sku",
        "barcode",
    )
    return {field: product[field] for field in fields if field in product}


def _search_catalog_with_criteria(message: str, criteria: dict) -> dict:
    if not isinstance(message, str) or not message.strip() or len(message) > 1000:
        raise ValueError("Invalid product search query")
    criteria = _validate_catalog_criteria(criteria)
    if criteria.get("excluded_ingredients") or criteria.get("excluded_product_functions"):
        raise UnsupportedCatalogFilterError(
            "Product data does not establish complete exclusion criteria"
        )
    search_text = _catalog_search_text(message, criteria)
    if search_text:
        criteria["search_text"] = search_text

    params = {}
    resolved_filters = {}
    unresolved_product_type = None
    product_type_search_fallback = False
    if criteria.get("product_category") or criteria.get("brand"):
        categories, brands = _recommendation_filter_options()
        if criteria.get("product_category"):
            category = _resolve_catalog_category(
                criteria["product_category"],
                categories,
            )
            if category is None:
                product_type_aliases = _known_product_type_aliases(
                    criteria["product_category"]
                )
                if product_type_aliases:
                    unresolved_product_type = product_type_aliases
                    product_type_search_fallback = not search_text
                    search_text = search_text or criteria["product_category"]
                    criteria["search_text"] = search_text
                else:
                    raise UnsupportedCatalogFilterError(
                        "Requested product category is not an unambiguous backend option"
                    )
            else:
                params["category"] = category["value"]
                resolved_filters["product_category"] = category["name"]
        if criteria.get("brand"):
            brand = _resolve_catalog_brand(criteria["brand"], brands)
            if brand is None:
                raise UnsupportedCatalogFilterError(
                    "Requested brand is not an unambiguous backend option"
                )
            params["brand"] = brand["value"]
            resolved_filters["brand"] = brand["name"]

    if criteria.get("skin_type"):
        skin_options = _recommendation_skin_type_options()
        skin_type = _resolve_catalog_skin_type(
            criteria["skin_type"],
            skin_options,
        )
        if skin_type is None:
            raise UnsupportedCatalogFilterError(
                "Requested skin type is not an exact backend option"
            )
        params["skintype"] = skin_type
        resolved_filters["skin_type"] = skin_type

    for criterion_field, backend_field in (
        ("min_price", "minPrice"),
        ("max_price", "maxPrice"),
    ):
        if criteria.get(criterion_field) is not None:
            params[backend_field] = str(criteria[criterion_field])
            resolved_filters[criterion_field] = str(criteria[criterion_field])
    if search_text:
        params["search"] = search_text

    local_filter_keys = _CATALOG_LIST_FIELDS | {"min_price", "max_price"}
    local_filters_requested = any(
        criteria.get(field)
        for field in local_filter_keys
    )
    if not params and not local_filters_requested:
        raise ValueError("Product search has no useful criteria")

    products, total = _fetch_catalog_products(params)
    match_type = "backend"
    unverified = 0
    if not products and search_text:
        fallback_params = {
            key: value for key, value in params.items() if key != "search"
        }
        products, total = _fetch_catalog_products(fallback_params)
        products, unverified = _catalog_filter_products(
            products,
            criteria,
            resolved_filters,
        )
        if unresolved_product_type:
            products = [
                product
                for product in products
                if _matches_known_product_type(product, unresolved_product_type)
            ]
        if product_type_search_fallback:
            products = products[:10]
            match_type = "backend_search" if products else "none"
        else:
            scored = [
                (product, _catalog_name_score(product, search_text))
                for product in products
            ]
            exact = [item for item in scored if item[1] >= 0.9]
            if exact:
                products = [item[0] for item in exact]
                match_type = "accent_or_identifier"
            else:
                fuzzy = [item for item in scored if item[1] >= 0.72]
                fuzzy.sort(key=lambda item: item[1], reverse=True)
                products = [item[0] for item in fuzzy[:10]]
                match_type = "fuzzy" if products else "none"
    else:
        products, unverified = _catalog_filter_products(
            products,
            criteria,
            resolved_filters,
        )
        if unresolved_product_type:
            products = [
                product
                for product in products
                if _matches_known_product_type(product, unresolved_product_type)
            ]
        if search_text:
            match_type = "backend_search"

    shown_products = products[:10]
    return {
        "items": [_safe_catalog_product(product) for product in shown_products],
        "product_type": criteria.get("product_category"),
        "attributes": list(
            dict.fromkeys(
                criteria.get("skin_concerns", [])
                + criteria.get("ingredients", [])
                + criteria.get("product_functions", [])
            )
        ),
        "search_text": search_text,
        "match_type": match_type,
        "clarification_required": bool(search_text and not product_type_search_fallback and len(products) > 1)
        or match_type == "fuzzy",
        "total_candidates": total,
        "matched_count": len(products),
        "unverified_filter_count": unverified,
        "applied_filters": resolved_filters,
        "criteria": {
            key: value
            for key, value in criteria.items()
            if key != "search_text"
        },
    }


def recommend_products(
    query: str,
    skin_type: str | None = None,
    product_category: str | None = None,
    brand: str | None = None,
    min_price: int | float | None = None,
    max_price: int | float | None = None,
    other_constraints: list | None = None,
) -> dict:
    if not isinstance(query, str) or not query.strip() or len(query.strip()) > 1000:
        raise ValueError("Invalid recommendation query")
    for value, field in (
        (skin_type, "skin_type"),
        (product_category, "product_category"),
        (brand, "brand"),
    ):
        if value is not None and (
            not isinstance(value, str) or not value.strip() or len(value) > 100
        ):
            raise ValueError(f"Invalid recommendation {field}")
    for value in (min_price, max_price):
        if value is not None and (
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not Decimal(str(value)).is_finite()
            or value < 0
        ):
            raise ValueError("Invalid recommendation price")
    if min_price is not None and max_price is not None and min_price > max_price:
        raise ValueError("Invalid recommendation price range")
    if other_constraints is None:
        other_constraints = []
    if not isinstance(other_constraints, list):
        raise ValueError("Invalid recommendation constraints")

    resolved_category = None
    resolved_brand = None
    resolved_skin_type = None
    unresolved_preferences = []
    if product_category is not None or brand is not None:
        categories, brands = _recommendation_filter_options()
        if product_category is not None:
            resolved_category = _resolve_category_filter(
                product_category,
                categories,
            )
            if resolved_category is None:
                raise UnsupportedRecommendationFilterError(
                    "Requested product category is not an unambiguous backend option"
                )
        if brand is not None:
            resolved_brand = _resolve_brand_preference(brand, brands)
            if resolved_brand is None:
                unresolved_preferences.append(
                    {"field": "brand", "value": brand}
                )
    if skin_type is not None:
        skin_options = _recommendation_skin_type_options()
        resolved_skin_type = _resolve_skin_type_preference(
            skin_type,
            skin_options,
        )
        if resolved_skin_type is None:
            unresolved_preferences.append(
                {"field": "skin_type", "value": skin_type}
            )

    params = {}
    if resolved_category is not None:
        params["category"] = resolved_category["value"]
    if min_price is not None:
        params["minPrice"] = min_price
    if max_price is not None:
        params["maxPrice"] = max_price

    products, total = _fetch_recommendation_products(params)
    ranked = []
    for product in products:
        price = _recommendation_price(product)
        if min_price is not None and (price is None or price < Decimal(str(min_price))):
            continue
        if max_price is not None and (price is None or price > Decimal(str(max_price))):
            continue

        product_brand = product.get("Brands") or product.get("brandname")
        matched_preferences = []
        if (
            resolved_brand
            and isinstance(product_brand, str)
            and _normalize_recommendation_label(product_brand)
            == _normalize_recommendation_label(resolved_brand)
        ):
            matched_preferences.append("brand")
        product_skin_type = product.get("skintype")
        if (
            resolved_skin_type
            and isinstance(product_skin_type, str)
            and _normalize_recommendation_label(product_skin_type)
            == _normalize_recommendation_label(resolved_skin_type)
        ):
            matched_preferences.append("skin_type")

        safe_product = {
            field: product[field]
            for field in (
                "name",
                "alias",
                "Brands",
                "brandname",
                "price",
                "pricesale",
                "size",
                "unit",
                "skintype",
                "ingredients",
                "productfunction",
            )
            if field in product
        }
        ranked.append(
            {
                "product": safe_product,
                "matched_preferences": matched_preferences,
            }
        )

    ranked.sort(key=lambda item: -len(item["matched_preferences"]))
    return {
        "items": ranked[:10],
        "total_candidates": total,
        "applied_filters": {
            "product_category": (
                resolved_category["name"] if resolved_category else None
            ),
            "min_price": min_price,
            "max_price": max_price,
        },
        "resolved_preferences": {
            "brand": resolved_brand,
            "skin_type": resolved_skin_type,
        },
        "unresolved_preferences": unresolved_preferences,
        "other_constraints": other_constraints,
    }


def get_order(order_id: str, authorization: str | None = None):
    headers = {"Authorization": authorization} if authorization else None
    res = _request_with_retry(
        f"{BACKEND_URL}/api/orders/{order_id}",
        headers=headers,
    )
    if res.status_code == 404:
        return None
    if res.status_code == 200:
        return res.json()
    res.raise_for_status()
    return None


def get_product_detail(identifier: str):
    clean_identifier = str(identifier).strip() if isinstance(identifier, str) else ""
    if (
        not clean_identifier
        or len(clean_identifier) > 200
        or any(
            ord(char) < 32 or char in "/\\?#"
            for char in clean_identifier
        )
    ):
        raise ValueError("Invalid product identifier")

    encoded_identifier = quote(clean_identifier, safe="")
    response = _request_with_retry(
        f"{BACKEND_URL}/api/product-detail/{encoded_identifier}",
    )
    if response.status_code == 404:
        return None
    response.raise_for_status()
    try:
        return response.json()
    except ValueError as exc:
        raise InvalidBackendResponseError(
            "Product detail endpoint returned invalid JSON"
        ) from exc


def _fold_search_text(value: str) -> str:
    decomposed = unicodedata.normalize("NFD", value)
    without_marks = "".join(
        char for char in decomposed if unicodedata.category(char) != "Mn"
    )
    return without_marks.replace("đ", "d").replace("Đ", "d").casefold()


def _fetch_product_page(query: str | None, page: int):
    params = {
        "page": page,
        "limit": PRODUCT_DETAIL_SEARCH_PAGE_SIZE,
    }
    if query:
        params["q"] = query
    response = _request_with_retry(
        f"{BACKEND_URL}/api/products",
        params=params,
    )
    if response is None:
        raise InvalidBackendResponseError(
            "Product search endpoint returned no response"
        )
    response.raise_for_status()
    try:
        payload = response.json()
    except ValueError as exc:
        raise InvalidBackendResponseError(
            "Product search endpoint returned invalid JSON"
        ) from exc

    if (
        not isinstance(payload, dict)
        or payload.get("success") is not True
        or not isinstance(payload.get("data"), list)
        or isinstance(payload.get("total"), bool)
        or not isinstance(payload.get("total"), int)
        or payload["total"] < 0
        or any(not isinstance(item, dict) for item in payload["data"])
    ):
        raise InvalidBackendResponseError(
            "Product search endpoint returned an invalid response"
        )
    return payload["data"], payload["total"]


def _fetch_all_product_pages(query: str | None):
    first_page, total = _fetch_product_page(query, 1)
    if total > PRODUCT_DETAIL_SEARCH_MAX_ITEMS:
        raise ProductSearchTooBroadError(
            "Product search exceeded the safe pagination limit"
        )
    if len(first_page) > total:
        raise InvalidBackendResponseError(
            "Product search page contains more items than its total"
        )

    products = list(first_page)
    page_count = (total + PRODUCT_DETAIL_SEARCH_PAGE_SIZE - 1) // PRODUCT_DETAIL_SEARCH_PAGE_SIZE
    for page in range(2, page_count + 1):
        page_items, page_total = _fetch_product_page(query, page)
        if page_total != total:
            raise InvalidBackendResponseError(
                "Product search total changed during pagination"
            )
        products.extend(page_items)
    if len(products) != total:
        raise InvalidBackendResponseError(
            "Product search returned an incomplete paginated result"
        )
    product_keys = []
    for product in products:
        product_id = product.get("product_id")
        alias = product.get("alias")
        if isinstance(product_id, (str, int)) and not isinstance(product_id, bool):
            product_keys.append(str(product_id))
        elif isinstance(alias, str) and alias.strip():
            product_keys.append(alias.strip())
        else:
            raise InvalidBackendResponseError(
                "Product search result is missing its identifier"
            )
    if len(set(product_keys)) != total:
        raise InvalidBackendResponseError(
            "Product search pagination returned duplicate products"
        )
    return products


def _product_search_candidate(product: dict) -> dict:
    product_id = product.get("product_id")
    alias = product.get("alias")
    name = product.get("name")
    if isinstance(product_id, bool) or not isinstance(product_id, (str, int)):
        product_id = None
    if isinstance(alias, str):
        alias = alias.strip() or None
    else:
        alias = None
    if isinstance(name, str):
        name = name.strip()
    else:
        name = ""
    if not name or (product_id is None and alias is None):
        raise InvalidBackendResponseError(
            "Product search result is missing its name or identifier"
        )

    brand = product.get("brandname") or product.get("Brands") or product.get("brand")
    candidate = {
        "name": name,
        "brandname": brand.strip() if isinstance(brand, str) else "",
        "alias": alias,
        "product_id": str(product_id) if product_id is not None else None,
    }
    for field in ("size", "unit", "price", "pricesale"):
        if field in product:
            candidate[field] = product[field]
    return candidate


def _product_query_tokens(query: str, brand: str | None):
    tokens = re.findall(r"[^\W_]+(?:[._-][^\W_]+)*", query, flags=re.UNICODE)
    if brand:
        brand_tokens = re.findall(
            r"[^\W_]+(?:[._-][^\W_]+)*",
            brand,
            flags=re.UNICODE,
        )
        folded_tokens = [_fold_search_text(token) for token in tokens]
        folded_brand = [_fold_search_text(token) for token in brand_tokens]
        width = len(folded_brand)
        removed = set()
        if width:
            for start in range(len(folded_tokens) - width + 1):
                if folded_tokens[start : start + width] == folded_brand:
                    removed.update(range(start, start + width))
        tokens = [token for index, token in enumerate(tokens) if index not in removed]
    return [_fold_search_text(token) for token in tokens]


def _matches_product_detail_query(product: dict, query: str, brand: str | None):
    if brand:
        actual_brand = _fold_search_text(product.get("brandname", ""))
        if actual_brand != _fold_search_text(brand):
            return False

    query_tokens = _product_query_tokens(query, brand)
    product_text = _fold_search_text(
        f"{product.get('name', '')} {product.get('brandname', '')}"
    )
    return all(token in product_text for token in query_tokens)


def _deduplicate_products(products: list[dict]):
    unique = {}
    for product in products:
        candidate = _product_search_candidate(product)
        key = candidate["product_id"] or candidate["alias"]
        unique[key] = candidate
    return list(unique.values())


def search_products_for_detail(
    query: str,
    lookup_type: str = "name",
    brand: str | None = None,
) -> list[dict]:
    clean_query = query.strip() if isinstance(query, str) else ""
    clean_brand = brand.strip() if isinstance(brand, str) else ""
    if not clean_query or len(clean_query) > 200:
        raise ValueError("Invalid product search query")
    if not isinstance(lookup_type, str) or lookup_type not in {
        "name",
        "sku",
        "barcode",
        "code",
    }:
        raise ValueError("Invalid product lookup type")
    if clean_brand and len(clean_brand) > 100:
        raise ValueError("Invalid product brand")

    catalog_cache = None
    if lookup_type in {"sku", "barcode", "code"}:
        all_products = _fetch_all_product_pages(None)
        catalog_cache = all_products
        code = _fold_search_text(clean_query)
        fields = (
            ("sku",)
            if lookup_type == "sku"
            else ("barcode",)
            if lookup_type == "barcode"
            else ("sku", "barcode")
        )
        matches = [
            product
            for product in all_products
            if any(
                isinstance(product.get(field), str)
                and _fold_search_text(product[field].strip()) == code
                for field in fields
            )
        ]
        if matches or lookup_type in {"sku", "barcode"}:
            return _deduplicate_products(matches)

    products = _fetch_all_product_pages(clean_query)
    candidates = _deduplicate_products(products)
    matching = [
        product
        for product in candidates
        if _matches_product_detail_query(product, clean_query, clean_brand or None)
    ]

    if not matching and clean_brand and clean_brand.casefold() != clean_query.casefold():
        brand_products = _fetch_all_product_pages(clean_brand)
        matching = [
            product
            for product in _deduplicate_products(brand_products)
            if _matches_product_detail_query(product, clean_query, clean_brand)
        ]

    if not matching:
        catalog = (
            catalog_cache
            if catalog_cache is not None
            else _fetch_all_product_pages(None)
        )
        catalog_candidates = _deduplicate_products(catalog)
        matching = [
            product
            for product in catalog_candidates
            if _matches_product_detail_query(
                product,
                clean_query,
                clean_brand or None,
            )
        ]

    return sorted(
        matching,
        key=lambda product: (
            product["name"].casefold(),
            product["brandname"].casefold(),
            str(product.get("size") or "").casefold(),
            product["product_id"] or product["alias"],
        ),
    )
