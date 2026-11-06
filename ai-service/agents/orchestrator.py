import re


CONVERSATIONAL_INTENTS = {"GREETING", "UNKNOWN", "GENERAL_QUERY"}
ORDER_INTENTS = {"ORDER.RETURN", "ORDER.CANCEL", "ORDER.TRACK", "ORDER_RETURN", "ORDER_CANCEL", "ORDER_TRACK"}
PRODUCT_INTENTS = {"PRODUCT.SEARCH", "PRODUCT.RECOMMEND", "PRODUCT.DETAIL", "PRODUCT_SEARCH", "PRODUCT_RECOMMEND", "PRODUCT_DETAIL"}
SERVICE_INTENTS = {"CLINIC.SERVICE", "CLINIC_SERVICE"}


class Orchestrator:
    def orchestrate(self, intent: str, message: str):
        normalized_intent = (intent or "UNKNOWN").strip().upper()
        plan = {
            "intent": normalized_intent,
            "requires_clarification": False,
            "clarification_message": "",
            "action": "llm_fallback",
            "tool_args": {},
            "response_mode": "conversation",
        }

        if normalized_intent in CONVERSATIONAL_INTENTS:
            return plan

        if normalized_intent in ORDER_INTENTS:
            plan["response_mode"] = "order"
            if normalized_intent in {"ORDER.RETURN", "ORDER_RETURN"}:
                plan["action"] = "reply_template"
                plan["response_mode"] = "return_policy"
            elif normalized_intent in {"ORDER.CANCEL", "ORDER_CANCEL"}:
                plan["action"] = "reply_template"
                plan["response_mode"] = "cancel_policy"
            else:
                order_id = self._extract_order_id(message)
                if order_id:
                    plan["action"] = "get_order"
                    plan["tool_args"] = {"order_id": order_id}
                    plan["response_mode"] = "order_tracking"
                else:
                    plan["requires_clarification"] = True
                    plan["clarification_message"] = (
                        "Bạn vui lòng cung cấp Mã đơn hàng để shop kiểm tra nhé."
                    )
                    plan["response_mode"] = "order_tracking"
            return plan

        if normalized_intent in PRODUCT_INTENTS:
            plan["action"] = "search_products"
            plan["response_mode"] = "catalog"
            plan["tool_args"] = {"query": message}
            return plan

        if normalized_intent in SERVICE_INTENTS:
            plan["action"] = "search_services"
            plan["response_mode"] = "service"
            plan["tool_args"] = {"query": message}
            return plan

        return plan

    @staticmethod
    def _extract_order_id(message: str) -> str | None:
        for token in re.findall(r"[#A-Za-z0-9-]+", message or ""):
            candidate = token.lstrip("#")
            if candidate.isdigit() or (
                len(candidate) >= 3
                and any(char.isdigit() for char in candidate)
                and any(char.isalpha() for char in candidate)
            ):
                return candidate
        return None
