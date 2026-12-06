import { useState } from "react";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

const STORE_ADDRESS = "182 Lê Duẩn, P. Trường Vinh, Nghệ An";
const MAP_URL =
  "https://maps.google.com/maps?q=182%20Le%20Duan%2C%20Truong%20Vinh%2C%20Nghe%20An&z=16&output=embed";

const INITIAL_FORM = {
  name: "",
  phone: "",
  email: "",
  message: "",
};

export default function ContactPage() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState(null);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((currentForm) => ({ ...currentForm, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setNotice(null);

    try {
      const response = await fetch(`${API_URL}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok || !result?.success) {
        throw new Error(result?.message || "Không thể gửi thông tin liên hệ");
      }

      setForm(INITIAL_FORM);
      setNotice({
        type: "success",
        text: "Cảm ơn bạn đã liên hệ. HOOGI sẽ phản hồi sớm nhất có thể.",
      });
    } catch (error) {
      console.error("Submit contact form error:", error);
      setNotice({
        type: "error",
        text: error.message || "Có lỗi xảy ra khi gửi thông tin liên hệ.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="contact-page">
      <div className="contact-page-shell">
        <nav className="contact-breadcrumb" aria-label="Điều hướng">
          <a href="/">Trang chủ</a>
          <span aria-hidden="true">›</span>
          <span>Liên hệ</span>
        </nav>

        <header className="contact-page-heading">
          <span>HOOGI CLINIC &amp; SPA</span>
          <h1>Liên hệ với chúng tôi</h1>
          <p>
            Hãy để lại thông tin, đội ngũ HOOGI sẵn sàng hỗ trợ và tư vấn cho
            bạn.
          </p>
        </header>

        <div className="contact-page-grid">
          <section className="contact-form-card">
            <div className="contact-card-heading">
              <span className="contact-card-icon" aria-hidden="true">
                ✉
              </span>
              <div>
                <h2>Gửi lời nhắn</h2>
                <p>Các trường có dấu * là bắt buộc.</p>
              </div>
            </div>

            {notice && (
              <div
                className={`contact-notice is-${notice.type}`}
                role={notice.type === "error" ? "alert" : "status"}
              >
                {notice.text}
              </div>
            )}

            <form className="contact-form" onSubmit={handleSubmit}>
              <label className="contact-field">
                <span>
                  Họ và tên <b>*</b>
                </span>
                <input
                  type="text"
                  name="name"
                  autoComplete="name"
                  maxLength={150}
                  value={form.name}
                  onChange={handleChange}
                  placeholder="Nhập họ và tên"
                  required
                />
              </label>

              <label className="contact-field">
                <span>
                  Số điện thoại <b>*</b>
                </span>
                <input
                  type="tel"
                  name="phone"
                  autoComplete="tel"
                  maxLength={15}
                  value={form.phone}
                  onChange={handleChange}
                  placeholder="Nhập số điện thoại"
                  required
                />
              </label>

              <label className="contact-field contact-field-full">
                <span>
                  Email <b>*</b>
                </span>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  maxLength={150}
                  value={form.email}
                  onChange={handleChange}
                  placeholder="example@email.com"
                  required
                />
              </label>

              <label className="contact-field contact-field-full">
                <span>
                  Nội dung cần hỗ trợ <b>*</b>
                </span>
                <textarea
                  name="message"
                  rows={5}
                  maxLength={5000}
                  value={form.message}
                  onChange={handleChange}
                  placeholder="Nhập nội dung lời nhắn của bạn"
                  required
                />
              </label>

              <button
                type="submit"
                className="contact-submit-button"
                disabled={submitting}
              >
                {submitting ? "Đang gửi..." : "Gửi liên hệ"}
              </button>
            </form>
          </section>

          <aside className="contact-info-card">
            <span className="contact-info-eyebrow">CHÚNG TÔI Ở ĐÂY</span>
            <h2>Thông tin cửa hàng</h2>
            <div className="contact-info-item">
              <span aria-hidden="true">⌖</span>
              <div>
                <strong>Địa chỉ</strong>
                <p>{STORE_ADDRESS}</p>
              </div>
            </div>
            <div className="contact-info-item">
              <span aria-hidden="true">☎</span>
              <div>
                <strong>Hotline</strong>
                <a href="tel:0382229999">0382 229 999</a>
                <small>Hỗ trợ từ 08:00 đến 22:00, cả T7 và CN</small>
              </div>
            </div>
            <div className="contact-info-note">
              Gửi thông tin qua biểu mẫu, nhân viên HOOGI sẽ liên hệ lại với
              bạn.
            </div>
          </aside>
        </div>

        <section className="contact-map-card">
          <div className="contact-map-heading">
            <div>
              <span className="contact-info-eyebrow">TÌM ĐƯỜNG ĐẾN HOOGI</span>
              <h2>Bản đồ cửa hàng</h2>
              <p>{STORE_ADDRESS}</p>
            </div>
            <a
              href="https://www.google.com/maps/search/?api=1&query=182%20Le%20Duan%2C%20Truong%20Vinh%2C%20Nghe%20An"
              target="_blank"
              rel="noreferrer"
              className="contact-map-link"
            >
              Mở Google Maps
            </a>
          </div>
          <iframe
            className="contact-map-frame"
            title="Bản đồ cửa hàng HOOGI tại 182 Lê Duẩn, Nghệ An"
            src={MAP_URL}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </section>
      </div>
    </main>
  );
}
