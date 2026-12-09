import { useState, useEffect, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  clearUserAuth,
  getUserAuthHeaders,
  getUserToken,
} from "../utils/auth";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");
const API = `${API_URL}/api/chatbot/chat`;
const DEFAULT_QUICK_REPLIES = ["Tư vấn da", "Đặt lịch", "Dịch vụ trị mụn", "Đơn hàng"];
const LOGIN_REQUIRED_MESSAGE =
  "Chào bạn! 😊\n\n" +
  "Rất vui vì bạn quan tâm đến HoGi Cosmetic. Để sử dụng trợ lý AI và nhận tư vấn " +
  "về sản phẩm, chăm sóc da cũng như các dịch vụ của chúng mình, bạn vui lòng " +
  "đăng nhập hoặc đăng ký tài khoản nhé!\n\n" +
  "Sau khi đăng nhập, mình sẽ sẵn sàng hỗ trợ bạn. 💚";

function formatMessageTime(timestamp) {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function cleanMarkdownResponse(text) {
  if (typeof text !== "string") return "";
  return text
    .replace(/^[ \t]*[-*•][ \t]*$/gm, "")
    .replace(/\n\s*\n\s*\n/g, "\n\n")
    .trim();
}

function getChatSessionId() {
  let sid = localStorage.getItem("HOOGI_chat_session_id");
  if (!sid) {
    sid = "session_" + Math.random().toString(36).substring(2, 15);
    localStorage.setItem("HOOGI_chat_session_id", sid);
  }
  return sid;
}

function formatLegacyProductList(text) {
  if (typeof text !== "string" || !text.includes("Hệ thống gợi ý cho bạn:"))
    return text;

  const match = cleanMarkdownResponse(text).match(
    /^(Hệ thống gợi ý cho bạn:)\s*(.+?)(\.\s*Bạn có thể[\s\S]*)$/,
  );
  if (!match) return text;

  const names = match[2]
    .split(/,\s*/)
    .map((name) => name.trim())
    .filter(Boolean);
  if (names.length < 2) return text;

  return `${match[1]} các sản phẩm/dịch vụ phù hợp:\n\n${names.map((name) => `- ${name}`).join("\n")}\n\n${match[3].replace(/^\.\s*/, "")}`;
}

function moisturizerSearch(messages, index) {
  const answer = messages[index];
  const question = messages[index - 1];
  if (answer?.sender !== "bot" || question?.sender !== "user" ||
      !/dưỡng ẩm/i.test(answer.text) || /gợi ý sản phẩm/i.test(question.text)) {
    return "";
  }
  const skinType = question.text.match(/da\s*(?:dầu|nhờn|khô|nhạy cảm|hỗn hợp)/i);
  return skinType ? `Gợi ý sản phẩm kem dưỡng ẩm cho ${skinType[0]}` : "";
}

export default function ChatbotWidget({ onOpenAuth }) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      sender: "bot",
      text: "Xin chào! Trợ lý HOOGI sẵn sàng hỗ trợ bạn.",
      time: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    },
  ]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [sessionId, setSessionId] = useState(getChatSessionId);
  const [quickReplies, setQuickReplies] = useState(DEFAULT_QUICK_REPLIES);
  const messagesEndRef = useRef(null);
  const panelRef = useRef(null);
  const resizeRef = useRef(null);
  const [panelBounds, setPanelBounds] = useState(null);

  const handleResizeStart = (event) => {
    const direction = event.target.dataset.resizeDirection;
    const panel = panelRef.current;
    if (!direction || !panel) return;

    const rect = panel.getBoundingClientRect();
    resizeRef.current = {
      pointerId: event.pointerId,
      direction,
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      pointerX: event.clientX,
      pointerY: event.clientY,
    };
    event.preventDefault();
    panel.setPointerCapture(event.pointerId);
  };

  const handleResizeMove = (event) => {
    const start = resizeRef.current;
    if (!start || event.pointerId !== start.pointerId) return;

    const isSmallViewport = window.matchMedia("(max-width: 520px)").matches;
    const margin = isSmallViewport ? 8 : 24;
    const maxWidth = Math.min(1000, window.innerWidth - margin * 2);
    const maxHeight = Math.min(1000, window.innerHeight - margin * 2);
    const deltaX = event.clientX - start.pointerX;
    const deltaY = event.clientY - start.pointerY;
    const horizontalEdge = start.direction.includes("e")
      ? "e"
      : start.direction.includes("w")
        ? "w"
        : "";
    const verticalEdge = start.direction.includes("n")
      ? "n"
      : start.direction.includes("s")
        ? "s"
        : "";

    let width = start.width;
    if (horizontalEdge) {
      const max = Math.min(
        maxWidth,
        horizontalEdge === "e"
          ? window.innerWidth - margin - start.left
          : start.left + start.width - margin,
      );
      width = Math.max(
        isSmallViewport ? 0 : 320,
        Math.min(max, start.width + (horizontalEdge === "e" ? deltaX : -deltaX)),
      );
    }

    let height = start.height;
    if (verticalEdge) {
      const max = Math.min(
        maxHeight,
        verticalEdge === "s"
          ? window.innerHeight - margin - start.top
          : start.top + start.height - margin,
      );
      height = Math.max(
        isSmallViewport ? 0 : 400,
        Math.min(max, start.height + (verticalEdge === "s" ? deltaY : -deltaY)),
      );
    }

    setPanelBounds({
      left: horizontalEdge === "w" ? start.left + start.width - width : start.left,
      top: verticalEdge === "n" ? start.top + start.height - height : start.top,
      width,
      height,
      right: "auto",
      bottom: "auto",
    });
  };

  const handleResizeEnd = (event) => {
    if (event.pointerId === resizeRef.current?.pointerId) {
      resizeRef.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen || isLoading || !getUserToken()) return;
    const controller = new AbortController();
    setHistoryLoading(true);
    fetch(`${API_URL}/api/chatbot/history?session_id=${encodeURIComponent(sessionId)}`, {
      headers: getUserAuthHeaders(),
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error("History unavailable");
        return response.json();
      })
      .then((data) => {
        if (Array.isArray(data.history) && data.history.length) {
          setMessages(data.history.map((item) => ({
            sender: item.role === "user" ? "user" : "bot",
            text: item.content,
            time: formatMessageTime(item.timestamp),
          })));
        }
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          setMessages((previous) => [...previous, {
            sender: "bot",
            text: "Không thể tải lịch sử trò chuyện. Bạn thử mở lại khung chat nhé.",
            time: "",
          }]);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setHistoryLoading(false);
      });
    return () => controller.abort();
  }, [isOpen, sessionId, isLoading]);

  useEffect(() => {
    if (isOpen) messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isOpen, isLoading]);

  const toggleChat = () => setIsOpen(!isOpen);
  const handleClearChat = () => {
    const sid = "session_" + Math.random().toString(36).substring(2, 15);
    localStorage.setItem("HOOGI_chat_session_id", sid);
    setSessionId(sid);
    setQuickReplies(DEFAULT_QUICK_REPLIES);
    setMessages([
      {
        sender: "bot",
        text: "Đã làm mới cuộc trò chuyện.",
        time: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      },
    ]);
  };

  const sendMessage = async (textToSend) => {
    if (historyLoading) return;
    const text = textToSend || inputValue;
    if (!text.trim()) return;

    const time = formatMessageTime(new Date());
    if (!getUserToken()) {
      if (!textToSend) setInputValue("");
      setMessages((p) => [
        ...p,
        { sender: "user", text: text.trim(), time },
        {
          sender: "bot",
          text: LOGIN_REQUIRED_MESSAGE,
          time: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        },
      ]);
      onOpenAuth?.();
      return;
    }

    setMessages((p) => [...p, { sender: "user", text: text.trim(), time }]);
    if (!textToSend) setInputValue("");
    setIsLoading(true);

    try {
      const res = await fetch(API, {
        method: "POST",
        headers: getUserAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          message: text.trim(),
          session_id: sessionId,
        }),
      });
      if (res.status === 401) {
        clearUserAuth();
        setMessages((p) => [
          ...p,
          {
            sender: "bot",
            text: LOGIN_REQUIRED_MESSAGE,
            time: new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
          },
        ]);
        onOpenAuth?.();
        return;
      }
      const data = await res.json();
      if (Array.isArray(data?.quick_replies)) {
        const replies = data.quick_replies
          .filter((reply) => typeof reply === "string" && reply.trim())
          .map((reply) => reply.trim())
          .slice(0, 5);
        setQuickReplies(
          replies.length ? replies : DEFAULT_QUICK_REPLIES,
        );
      }
      if (!res.ok) {
        if (data?.success === false && typeof data.reply === "string") {
          setMessages((p) => [
            ...p,
            {
              sender: "bot",
              text: cleanMarkdownResponse(data.reply),
              time: new Date().toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              }),
            },
          ]);
          return;
        }
        throw new Error(`API error status: ${res.status}`);
      }
      const reply = cleanMarkdownResponse(
        formatLegacyProductList(
          data.reply || data.response || "Xin lỗi, hiện tại chưa thể phản hồi.",
        ),
      );
      const replyTime = formatMessageTime(new Date());
      setMessages((p) => [
        ...p,
        { sender: "bot", text: reply, time: replyTime },
      ]);
    } catch (err) {
      console.error("Chatbot API Error:", err);
      const errTime = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      setMessages((p) => [
        ...p,
        { sender: "bot", text: "Lỗi kết nối Trợ lý AI.", time: errTime },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      {!isOpen && (
        <button
          className="HOOGI-chatbot-fab"
          onClick={toggleChat}
          aria-label="Chatbot"
          title="Trợ lý AI HOOGI"
        >
          <img
            width="40"
            height="240"
            src="https://img.icons8.com/3d-fluency/94/ai-robot--v7.png"
            alt="ai-robot--v7"
          />
          {/* <svg viewBox="0 0 24 24"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 9h12v2H6V9zm8 5H6v-2h8v2zm4-6H6V6h12v2z" /></svg> */}
        </button>
      )}

      {isOpen && (
        <div
          ref={panelRef}
          className="HOOGI-chatbot-window"
          style={panelBounds || undefined}
          onPointerMove={handleResizeMove}
          onPointerUp={handleResizeEnd}
          onPointerCancel={handleResizeEnd}
          onLostPointerCapture={handleResizeEnd}
        >
          <div
            className="HOOGI-chatbot-resize-handles"
            aria-hidden="true"
            onPointerDown={handleResizeStart}
          >
            {["n", "ne", "e", "se", "s", "sw", "w", "nw"].map((direction) => (
              <span
                key={direction}
                className={`HOOGI-chatbot-resize-handle HOOGI-resize-${direction}`}
                data-resize-direction={direction}
              />
            ))}
          </div>
          <div className="HOOGI-chatbot-header">
            <div className="HOOGI-chatbot-title-area">
              <div className="HOOGI-chatbot-avatar">
                <img
                  width="24"
                  height="24"
                  src="https://img.icons8.com/3d-fluency/94/ai-robot--v7.png"
                  alt="ai-robot--v7"
                />
              </div>
              <div className="HOOGI-chatbot-title-info">
                <h4>Trợ lý HOOGI</h4>
                <div className="HOOGI-chatbot-status">
                  <span className="HOOGI-status-dot"></span>
                  <span>Đang hoạt động</span>
                </div>
              </div>
            </div>
            <div className="HOOGI-chatbot-actions">
              <button
                className="HOOGI-chatbot-action-btn"
                onClick={handleClearChat}
                disabled={isLoading}
                title="Làm mới"
                aria-label="Làm mới cuộc trò chuyện"
              >
                <img
                  width="20"
                  height="20"
                  src="https://img.icons8.com/ios-glyphs/30/ffffff/refresh--v1.png"
                  alt="refresh--v1"
                />
              </button>
              <button
                className="HOOGI-chatbot-action-btn"
                onClick={toggleChat}
                title="Đóng"
                aria-label="Đóng chatbot"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="HOOGI-chatbot-body">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`HOOGI-chat-msg ${m.sender === "user" ? "user" : "bot"}`}
              >
                {m.sender === "bot" && (
                  <div className="HOOGI-msg-avatar">
                    <img
                      width="18"
                      height="18"
                      src="https://img.icons8.com/3d-fluency/94/ai-robot--v7.png"
                      alt="ai-robot--v7"
                    />
                  </div>
                )}
                <div>
                  <div className="HOOGI-msg-bubble">
                    {m.sender === "bot" ? (
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          table: ({ node: _node, ...props }) => (
                            <div className="HOOGI-table-scroll" role="region" aria-label="Bảng nội dung" tabIndex={0}>
                              <table {...props} />
                            </div>
                          ),
                        }}
                      >
                        {m.text}
                      </ReactMarkdown>
                    ) : (
                      m.text
                    )}
                  </div>
                  {moisturizerSearch(messages, i) && (
                    <button
                      className="HOOGI-quick-chip"
                      type="button"
                      disabled={isLoading || historyLoading}
                      onClick={() => sendMessage(moisturizerSearch(messages, i))}
                    >
                      Tìm sản phẩm phù hợp
                    </button>
                  )}
                  <span className="HOOGI-msg-time">{m.time}</span>
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="HOOGI-chat-msg bot">
                <div className="HOOGI-msg-avatar">AI</div>
                <div className="HOOGI-msg-bubble">
                  <div className="HOOGI-typing-indicator">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="HOOGI-chatbot-quick-replies">
            {quickReplies.map((c, i) => (
              <button
                key={i}
                className="HOOGI-quick-chip"
                onClick={() => sendMessage(c === "Đơn hàng" ? "Tra cứu đơn hàng" : c)}
                type="button"
                disabled={isLoading || historyLoading}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="HOOGI-chatbot-footer">
            <input
              type="text"
              className="HOOGI-chatbot-input"
              placeholder="Nhập tin nhắn..."
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) =>
                e.key === "Enter" &&
                !e.shiftKey &&
                (e.preventDefault(), sendMessage())
              }
              disabled={isLoading || historyLoading}
            />
            <button
              className="HOOGI-chatbot-send-btn"
              onClick={() => sendMessage()}
              disabled={isLoading || historyLoading || !inputValue.trim()}
              aria-label="Gửi"
            >
              <svg viewBox="0 0 24 24">
                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
