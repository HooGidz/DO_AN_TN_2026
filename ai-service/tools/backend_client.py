import os
import re
import requests
from dotenv import load_dotenv

load_dotenv()
BACKEND_URL = os.getenv("BACKEND_URL", "http://localhost:5000")

PRODUCT_TYPE_ALIASES = {
    "kem chống nắng": ("kem chống nắng", "chống nắng", "sunscreen", "sun cream"),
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
    "da dầu": ("da dầu", "da nhờn", "dầu nhờn"),
    "da khô": ("da khô", "khô căng", "thiếu ẩm"),
    "da nhạy cảm": ("da nhạy cảm", "da dễ kích ứng"),
    "da hỗn hợp": ("da hỗn hợp", "hỗn hợp thiên dầu", "hỗn hợp thiên khô"),
    "thâm mụn": ("thâm mụn", "thâm sau mụn", "vết thâm"),
    "tàn nhang": ("tàn nhang",),
    "nám da": ("nám da", "nám", "đốm nâu"),
    "lão hóa": ("lão hóa", "chống nhăn", "nếp nhăn"),
    "lỗ chân lông": ("lỗ chân lông", "se khít lỗ chân lông"),
    "phục hồi": ("phục hồi", "tổn thương", "hàng rào bảo vệ da"),
    "sáng da": ("sáng da", "trắng da", "đều màu da"),
    "mụn": ("mụn",),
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
            "usageguide",
        )
    ).lower()

def _search_resource(resource: str, keyword: str) -> list:
    try:
        response = requests.get(
            f"{BACKEND_URL}/api/{resource}",
            params={"search": keyword},
            timeout=5,
        )
        if response.status_code == 200:
            return _items_from_response(response.json())
    except requests.RequestException as exc:
        print(f"Error searching {resource} for '{keyword}': {exc}")
    return []

def search_catalog(message: str) -> dict:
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
                attribute in _item_search_text(item) for attribute in attributes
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

def search_items_from_backend(message: str):
    return search_catalog(message)["items"]


def search_services(message: str) -> list:
    keywords = extract_search_keywords(message)
    results = []
    for keyword in keywords:
        for item in _search_resource("services", keyword):
            if item not in results:
                results.append(item)
    return results[:10]


def search_products(query: str):
    return search_items_from_backend(query)

def get_order(order_id: str):
    try:
        res = requests.get(f"{BACKEND_URL}/api/order/{order_id}", timeout=5)
        if res.status_code == 200:
            return res.json()
    except Exception as e:
        print(f"Error fetching order {order_id}: {e}")
    return None
