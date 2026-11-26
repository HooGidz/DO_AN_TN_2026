import requests

from tools.backend_client import get_order, search_catalog, search_services


class Executor:
    def execute(self, plan: dict, authorization: str | None = None) -> dict:
        action = plan.get("action")
        args = plan.get("tool_args", {})

        if action == "require_auth":
            return {
                "status": "unauthorized",
                "message": plan.get("clarification_message", "Bạn cần đăng nhập."),
                "type": "auth",
            }

        if action == "search_products":
            query = args.get("query", "")
            try:
                search_result = search_catalog(query)
                return {
                    "status": "success",
                    "data": search_result["items"],
                    "type": "products",
                    "product_type": search_result["product_type"],
                    "attributes": search_result["attributes"],
                }
            except requests.RequestException as exc:
                print(f"[Executor Error] Product search failed: {exc}")
                return {
                    "status": "error",
                    "data": None,
                    "message": "Chưa thể kết nối tới hệ thống sản phẩm.",
                    "type": "products",
                }

        elif action == "search_services":
            try:
                return {
                    "status": "success",
                    "data": search_services(args.get("query", "")),
                    "type": "services",
                }
            except requests.RequestException as exc:
                print(f"[Executor Error] Service search failed: {exc}")
                return {
                    "status": "error",
                    "data": None,
                    "message": "Chưa thể kết nối tới hệ thống dịch vụ.",
                    "type": "services",
                }

        elif action == "get_order":
            order_id = args.get("order_id", "")
            try:
                result = get_order(order_id, authorization=authorization)
            except requests.HTTPError as exc:
                status_code = exc.response.status_code if exc.response is not None else None
                if status_code in {401, 403}:
                    return {
                        "status": "unauthorized",
                        "data": None,
                        "message": "Vui lòng đăng nhập để tra cứu đơn hàng.",
                        "type": "order",
                    }
                print(f"[Executor Error] Order lookup failed: {exc}")
                return {
                    "status": "error",
                    "data": None,
                    "message": "Chưa thể kết nối để tra cứu đơn hàng. Vui lòng thử lại sau.",
                    "type": "order",
                }
            except requests.RequestException as exc:
                print(f"[Executor Error] Order lookup failed: {exc}")
                return {
                    "status": "error",
                    "data": None,
                    "message": "Chưa thể kết nối để tra cứu đơn hàng. Vui lòng thử lại sau.",
                    "type": "order",
                }
            if isinstance(result, dict) and result:
                return {"status": "success", "data": result, "type": "order"}
            return {
                "status": "not_found",
                "data": None,
                "message": f"Không tìm thấy đơn hàng với mã #{order_id}",
                "type": "order",
            }

        elif action == "reply_template" or action == "llm_fallback":
            return {"status": "success", "data": None, "type": action}

        return {"status": "idle", "data": None, "type": "none"}
