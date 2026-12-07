import re
from typing import Dict, Any, Optional

CONVERSATIONAL_INTENTS = {"GREETING", "GENERAL_QUERY"}
AUTH_REQUIRED_ORDER_INTENTS = {"ORDER.CANCEL", "ORDER.TRACK", "ORDER_CANCEL", "ORDER_TRACK"}
ORDER_INTENTS = AUTH_REQUIRED_ORDER_INTENTS | {"ORDER.RETURN", "ORDER_RETURN"}
PRODUCT_INTENTS = {"PRODUCT.SEARCH", "PRODUCT.RECOMMEND", "PRODUCT.DETAIL", "PRODUCT_SEARCH", "PRODUCT_RECOMMEND", "PRODUCT_DETAIL"}
SERVICE_INTENTS = {"CLINIC.SERVICE", "CLINIC_SERVICE"}
SKINCARE_INTENTS = {"SKINCARE.ADVICE", "SKINCARE.ROUTINE", "SKINCARE.CONCERN"}
FAQ_INTENTS = {"FAQ.SHIPPING", "FAQ.POLICY", "FAQ.PAYMENT", "FAQ.GENERAL"}


class Orchestrator:
    def orchestrate(
        self,
        intent_result: Any,
        message: str = "",
        customer_id: Optional[str] = None,
        context: Optional[Dict[str, Any]] = None,
    ) -> dict:
        if hasattr(intent_result, "intent"):
            normalized_intent = str(intent_result.intent or "UNKNOWN").strip().upper()
            entities = getattr(intent_result, "entities", {})
        elif isinstance(intent_result, dict):
            normalized_intent = str(intent_result.get("intent") or "UNKNOWN").strip().upper()
            entities = intent_result.get("entities", {})
            secondary_intents = intent_result.get("secondary_intents", [])
        else:
            normalized_intent = str(intent_result or "UNKNOWN").strip().upper()
            entities = {}
            secondary_intents = []
        if not isinstance(entities, dict):
            entities = {}
        if hasattr(intent_result, "intent"):
            secondary_intents = getattr(intent_result, "secondary_intents", [])
        if not isinstance(secondary_intents, list):
            secondary_intents = []

        plan = {
            "intent": normalized_intent,
            "entities": entities,
            "secondary_intents": [
                str(intent).strip().upper()
                for intent in secondary_intents
                if isinstance(intent, str) and intent.strip()
            ],
            "requires_clarification": False,
            "clarification_message": "",
            "action": "llm_fallback",
            "tool_args": {},
            "response_mode": "conversation",
        }

        if (
            isinstance(context, dict)
            and context.get("follow_up_candidate") is True
            and context.get("has_assistant_context") is not True
            and normalized_intent not in ORDER_INTENTS
        ):
            plan["requires_clarification"] = True
            plan["response_mode"] = "clarification"
            plan["clarification_message"] = (
                "Mình chưa thấy lựa chọn hoặc sản phẩm được nhắc tới trong ngữ cảnh "
                "hiện tại. Bạn gửi tên sản phẩm hoặc nhắc lại lựa chọn giúp mình nhé."
            )
            return plan

        if normalized_intent in CONVERSATIONAL_INTENTS:
            return plan

        if normalized_intent == "UNKNOWN":
            plan["requires_clarification"] = True
            plan["response_mode"] = "clarification"
            plan["clarification_message"] = (
                "Mình chưa rõ nhu cầu của bạn. Bạn muốn tìm sản phẩm, hỏi cách chăm sóc "
                "da, thông tin đơn hàng hay chính sách của HOOGI ạ?"
            )
            return plan

        if normalized_intent in ORDER_INTENTS:
            if normalized_intent in AUTH_REQUIRED_ORDER_INTENTS and (
                customer_id is None or not str(customer_id).strip()
            ):
                plan["response_mode"] = "require_auth"
                plan["action"] = "require_auth"
                plan["requires_clarification"] = True
                plan["clarification_message"] = (
                    "Bạn cần đăng nhập để tra cứu hoặc quản lý đơn hàng."
                )
                return plan

            if normalized_intent in {"ORDER.RETURN", "ORDER_RETURN"}:
                plan["action"] = "reply_template"
                plan["response_mode"] = "return_policy"
            elif normalized_intent in {"ORDER.CANCEL", "ORDER_CANCEL"}:
                order_id = self._validated_order_id(entities.get("order_id"))
                order_id = order_id or self._extract_order_id(message)
                if order_id:
                    plan["action"] = "reply_template"
                    plan["response_mode"] = "cancel_policy"
                    plan["tool_args"] = {"order_id": str(order_id)}
                else:
                    plan["requires_clarification"] = True
                    plan["clarification_message"] = (
                        "Bạn vui lòng cung cấp Mã đơn hàng cần hủy để shop hỗ trợ nhé."
                    )
                    plan["response_mode"] = "cancel_policy"
            else:
                order_id = self._validated_order_id(entities.get("order_id"))
                order_id = order_id or self._extract_order_id(message)
                if order_id:
                    plan["action"] = "get_order"
                    plan["tool_args"] = {"order_id": str(order_id)}
                    plan["response_mode"] = "order_tracking"
                else:
                    plan["requires_clarification"] = True
                    plan["clarification_message"] = (
                        "Bạn vui lòng cung cấp Mã đơn hàng để shop kiểm tra nhé."
                    )
                    plan["response_mode"] = "order_tracking"
            return plan

        if normalized_intent in {"PRODUCT.DETAIL", "PRODUCT_DETAIL"}:
            plan["requires_clarification"] = True
            plan["response_mode"] = "clarification"
            plan["clarification_message"] = (
                "Bạn cho mình xin tên sản phẩm cụ thể nhé. Hiện mình chưa xác định được "
                "sản phẩm đang được nhắc tới để kiểm tra chi tiết chính xác."
            )
            return plan

        if normalized_intent in SKINCARE_INTENTS:
            plan["response_mode"] = "conversation"
            plan["fallback_reason"] = "skincare_knowledge_not_connected"
            return plan

        if normalized_intent in FAQ_INTENTS:
            plan["requires_clarification"] = True
            plan["response_mode"] = "clarification"
            plan["clarification_message"] = (
                "Mình chưa có dữ liệu HOOGI đã xác minh cho thông tin này nên không muốn "
                "trả lời sai. Bạn vui lòng liên hệ CSKH hoặc cho biết thêm nội dung cần kiểm tra nhé."
            )
            return plan

        if normalized_intent in PRODUCT_INTENTS:
            plan["action"] = "search_products"
            plan["response_mode"] = "catalog"
            plan["tool_args"] = {"query": message, "entities": entities}
            return plan

        if normalized_intent in SERVICE_INTENTS:
            plan["action"] = "search_services"
            plan["response_mode"] = "service"
            plan["tool_args"] = {"query": message, "entities": entities}
            return plan

        return plan

    @staticmethod
    def _extract_order_id(message: str) -> str | None:
        message = message or ""
        contextual_match = re.search(
            r"\b(?:"
            r"mã\s*(?:(?:đơn(?:\s*hàng)?|order)\s*)?"
            r"|(?:đơn(?:\s*hàng)?|order)\s*mã\s*"
            r"|order\s*(?:id|no|number)\s*"
            r")"
            r"\s*(?:(?:là|số|[:#-])\s*)*([A-Za-z0-9-]+)",
            message,
            flags=re.IGNORECASE,
        )
        if contextual_match:
            candidate = contextual_match.group(1).lstrip("#")
            if Orchestrator._is_order_id(candidate, allow_short_numeric=True):
                return candidate

        for token in re.findall(r"(?<!\w)#?[A-Za-z0-9-]+", message):
            candidate = token.lstrip("#")
            if Orchestrator._is_order_id(candidate):
                return candidate
        return None

    @staticmethod
    def _is_order_id(candidate: str, allow_short_numeric: bool = False) -> bool:
        candidate = candidate.strip()
        if candidate.lower() in {"shop", "HOOGI", "admin", "là", "số", "của"}:
            return False
        if not re.fullmatch(r"[A-Za-z0-9-]+", candidate):
            return False
        if candidate.isdigit():
            return len(candidate) >= (1 if allow_short_numeric else 4)
        return (
            len(candidate) >= 4
            and any(char.isdigit() for char in candidate)
            and any(char.isalpha() for char in candidate)
        )

    @staticmethod
    def _validated_order_id(value: Any) -> Optional[str]:
        if value is None:
            return None
        candidate = str(value).strip()
        return (
            candidate
            if Orchestrator._is_order_id(candidate, allow_short_numeric=True)
            else None
        )
