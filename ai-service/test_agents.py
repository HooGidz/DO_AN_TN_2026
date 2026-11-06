import sys
import os

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from agents.input_processor import InputProcessor
from agents.intent_classifier import IntentClassifier
from agents.orchestrator import Orchestrator
from agents.executor import Executor
from agents.response_generator import ResponseGenerator
from memory.chat_history import chat_memory

def test_pipeline():
    print("Running Pipeline Tests...")
    
    ip = InputProcessor()
    ic = IntentClassifier()
    orc = Orchestrator()
    exe = Executor()
    rg = ResponseGenerator()
    
    session_id = "test_session_123"
    
    # Test 1: Greeting
    msg1 = "Xin chào shop"
    p1 = ip.process(session_id, msg1)
    intent1 = ic.classify(p1["message"])
    assert intent1 in ("GREETING",), f"Expected GREETING, got {intent1}"
    plan1 = orc.orchestrate(intent1, p1["message"])
    res1 = exe.execute(plan1)
    reply1, qr1 = rg.generate(intent1, plan1, res1, msg1, p1["history"])
    print(f"Test 1 (GREETING) Passed: {reply1}")

    # Test 2: Order Track without ID
    msg2 = "Kiểm tra đơn hàng giùm mình"
    p2 = ip.process(session_id, msg2)
    intent2 = ic.classify(p2["message"])
    assert intent2 in ("ORDER_TRACK", "ORDER.TRACK"), f"Expected ORDER_TRACK or ORDER.TRACK, got {intent2}"
    plan2 = orc.orchestrate(intent2, p2["message"])
    assert plan2["requires_clarification"] == True
    res2 = exe.execute(plan2)
    reply2, qr2 = rg.generate(intent2, plan2, res2, msg2, p2["history"])
    print(f"Test 2 (ORDER_TRACK missing ID) Passed: {reply2}")

    # Test 3: Product Search
    msg3 = "tìm kem trị mụn"
    p3 = ip.process(session_id, msg3)
    intent3 = ic.classify(p3["message"])
    assert intent3 in ("PRODUCT_SEARCH", "PRODUCT.SEARCH"), f"Expected PRODUCT_SEARCH or PRODUCT.SEARCH, got {intent3}"
    plan3 = orc.orchestrate(intent3, p3["message"])
    res3 = exe.execute(plan3)
    reply3, qr3 = rg.generate(intent3, plan3, res3, msg3, p3["history"])
    print(f"Test 3 (PRODUCT_SEARCH) Passed: {reply3}")

    print("All Pipeline Agent tests passed successfully!")

if __name__ == "__main__":
    test_pipeline()
