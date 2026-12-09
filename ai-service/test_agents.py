import os

if (
    __name__ == "__main__"
    and os.environ.get("HOOGI_ALLOW_LIVE_PIPELINE_TEST") != "1"
):
    raise SystemExit(
        "Live pipeline test not run. Set HOOGI_ALLOW_LIVE_PIPELINE_TEST=1 "
        "only in an approved test environment."
    )

import sys
import asyncio

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from agents.input_processor import InputProcessor
from agents.intent_classifier import IntentClassifier
from agents.orchestrator import Orchestrator
from agents.executor import Executor
from agents.response_generator import ResponseGenerator
from memory.chat_history import chat_memory


async def test_pipeline():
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
    intent1 = await ic.run(p1)
    assert intent1.intent in ("GREETING",), f"Expected GREETING, got {intent1.intent}"
    plan1 = orc.orchestrate(intent1, p1.message)
    res1 = exe.execute(plan1)
    reply1, qr1 = await rg.generate(intent1.intent, plan1, res1, msg1, p1.history)
    print(f"Test 1 (GREETING) Passed: {reply1}")

    # Test 2: Order Track without ID
    msg2 = "Kiểm tra đơn hàng giùm mình"
    p2 = ip.process(session_id, msg2)
    intent2 = await ic.run(p2)
    assert intent2.intent in (
        "ORDER_TRACK",
        "ORDER.TRACK",
    ), f"Expected ORDER_TRACK or ORDER.TRACK, got {intent2.intent}"
    plan2 = orc.orchestrate(intent2, p2.message)
    assert plan2["requires_clarification"] == True
    res2 = exe.execute(plan2)
    reply2, qr2 = await rg.generate(intent2.intent, plan2, res2, msg2, p2.history)
    print(f"Test 2 (ORDER_TRACK missing ID) Passed: {reply2}")

    # Test 3: Product Search
    msg3 = "tìm kem trị mụn"
    p3 = ip.process(session_id, msg3)
    intent3 = await ic.run(p3)
    assert intent3.intent in (
        "PRODUCT_SEARCH",
        "PRODUCT.SEARCH",
    ), f"Expected PRODUCT_SEARCH or PRODUCT.SEARCH, got {intent3.intent}"
    plan3 = orc.orchestrate(intent3, p3.message)
    res3 = exe.execute(plan3)
    reply3, qr3 = await rg.generate(intent3.intent, plan3, res3, msg3, p3.history)
    print(f"Test 3 (PRODUCT_SEARCH) Passed: {reply3}")

    print("All Pipeline Agent tests passed successfully!")


if __name__ == "__main__":
    asyncio.run(test_pipeline())
