import asyncio
from unittest.mock import AsyncMock, patch

import pytest
from fastapi import HTTPException

import main


def test_history_requires_internal_auth():
    with patch.object(main, "_is_trusted_chat_request", return_value=False):
        with pytest.raises(HTTPException) as error:
            asyncio.run(main.chat_history("session", None, "7"))
    assert error.value.status_code == 401


def test_history_is_scoped_to_verified_user():
    with patch.object(main, "_is_trusted_chat_request", return_value=True), patch.object(
        main, "get_chat_history", new_callable=AsyncMock,
        return_value=[{"role": "user", "content": "hello"}],
    ) as lookup:
        result = asyncio.run(main.chat_history("session", "secret", "7"))
    lookup.assert_awaited_once_with("account:7:session:session", "7")
    assert result["history"][0]["content"] == "hello"


def test_invalid_session_is_rejected():
    with patch.object(main, "_is_trusted_chat_request", return_value=True):
        with pytest.raises(HTTPException) as error:
            asyncio.run(main.chat_history("default_session", "secret", "7"))
    assert error.value.status_code == 400
