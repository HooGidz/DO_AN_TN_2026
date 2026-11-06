from tools.backend_client import get_order, search_catalog, search_services

class Executor:
    def execute(self, plan: dict):
        action = plan.get("action")
        args = plan.get("tool_args", {})
        
        if action == "search_products":
            query = args.get("query", "")
            search_result = search_catalog(query)
            return {
                "status": "success",
                "data": search_result["items"],
                "type": "products",
                "product_type": search_result["product_type"],
                "attributes": search_result["attributes"],
            }

        elif action == "search_services":
            return {
                "status": "success",
                "data": search_services(args.get("query", "")),
                "type": "services",
            }
            
        elif action == "get_order":
            order_id = args.get("order_id", "")
            result = get_order(order_id)
            if result:
                return {"status": "success", "data": result, "type": "order"}
            else:
                return {"status": "not_found", "message": f"Không tìm thấy đơn hàng với mã #{order_id}", "type": "order"}
                
        elif action == "reply_template" or action == "llm_fallback":
            return {"status": "success", "data": None, "type": action}
            
        return {"status": "idle", "data": None, "type": "none"}
