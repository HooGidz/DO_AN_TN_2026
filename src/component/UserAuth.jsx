import { useEffect, useState } from "react";
import Cookies from "js-cookie";

const initialRegisterForm = {
  account: "",
  phone: "",
  captcha: "",
  verificationCode: "",
  password: "",
  fullName: "",
  gender: "Nam",
  day: "",
  month: "",
  year: "",
  terms: false,
  promotions: false,
  dataProcessing: false,
};

function SocialButton({ provider, icon, onClick }) {
  return (
    <button
      className={`auth-social-button auth-social-button--${provider.toLowerCase()}`}
      type="button"
      onClick={onClick}
    >
      <span className="auth-social-icon" aria-hidden="true">
        {icon}
      </span>
      {provider}
    </button>
  );
}

function Field({
  label,
  name,
  type = "text",
  value,
  onChange,
  placeholder,
  required = false,
  minLength,
  maxLength,
}) {
  return (
    <label className="auth-field">
      <span>{label}</span>
      <input
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        minLength={minLength}
        maxLength={maxLength}
        onInvalid={(e) => {
          if (e.target.validity.valueMissing) {
            e.target.setCustomValidity("Vui lòng điền thông tin này.");
          } else if (e.target.validity.tooShort) {
            e.target.setCustomValidity(
              `Vui lòng nhập ít nhất ${e.target.minLength} ký tự.`,
            );
          } else {
            e.target.setCustomValidity("");
          }
        }}
        onInput={(e) => e.target.setCustomValidity("")}
      />
    </label>
  );
}

function UserAuth({
  isOpen = true,
  initialMode = "login",
  onClose = () => {},
  onSubmit,
}) {
  const [isLogin, setIsLogin] = useState(initialMode === "login");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginForm, setLoginForm] = useState({
    account: "",
    password: "",
    remember: false,
  });
  const [registerForm, setRegisterForm] = useState(initialRegisterForm);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const updateLogin = (event) => {
    const { name, value, checked, type } = event.target;
    setLoginForm((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const updateRegister = (event) => {
    const { name, value, checked, type } = event.target;
    setRegisterForm((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);

    const API_URL = (
      import.meta.env.VITE_API_URL || "http://localhost:5000"
    ).replace(/\/+$/, "");

    const endpoint = isLogin
      ? `${API_URL}/api/user-auth/login`
      : `${API_URL}/api/user-auth/register`;

    const payload = isLogin
      ? { account: loginForm.account, password: loginForm.password }
      : registerForm;

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.message ||
            (isLogin
              ? "Đăng nhập không thành công"
              : "Đăng ký không thành công"),
        );
      }

      if (result?.token) {
        // Save to js-cookie with 1 hour expiration (expires: 1/24), path: '/', sameSite: 'Lax'
        Cookies.set("userToken", result.token, {
          expires: 24 / 24,
          path: "/",
          sameSite: "Lax",
        });
        if (result.user) {
          Cookies.set("HOOGI_user", JSON.stringify(result.user), {
            expires: 24 / 24,
            path: "/",
            sameSite: "Lax",
          });
        }
        localStorage.removeItem("userToken");
        localStorage.removeItem("HOOGI_user");
        localStorage.removeItem("HOOGI_user_token");

        // Merge guest cart if exists
        const guestCart = localStorage.getItem("HOOGI_cart");
        if (guestCart) {
          try {
            const items = JSON.parse(guestCart);
            if (Array.isArray(items) && items.length > 0) {
              await fetch(`${API_URL}/api/cart/merge`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${result.token}`,
                },
                body: JSON.stringify({ items }),
              });
            }
          } catch (e) {
            console.error("Merge cart failed", e);
          }
          localStorage.removeItem("HOOGI_cart");
        }
      }

      onSubmit?.({
        type: isLogin ? "login" : "register",
        data: isLogin ? loginForm : registerForm,
        result,
      });

      onClose();
      window.location.reload();
    } catch (err) {
      setErrorMessage(err.message || "Không thể kết nối đến máy chủ");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="auth-modal-overlay"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <section
        className="auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
      >
        <button
          className="auth-close-button"
          type="button"
          onClick={onClose}
          aria-label="Đóng cửa sổ xác thực"
        >
          &times;
        </button>

        <div className="auth-modal-header">
          <p className="auth-eyebrow">CHÀO MỪNG BẠN</p>
          <h2 id="auth-modal-title">
            {isLogin ? "Đăng nhập tài khoản" : "Đăng ký tài khoản"}
          </h2>
          <div className="auth-tab-indicator" aria-hidden="true">
            <span className={isLogin ? "is-active" : ""} />
            <span className={!isLogin ? "is-active" : ""} />
          </div>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {errorMessage && (
            <div
              className="auth-error-banner"
              style={{
                backgroundColor: "#fee2e2",
                color: "#991b1b",
                padding: "10px 14px",
                borderRadius: "6px",
                marginBottom: "16px",
                fontSize: "14px",
                textAlign: "center",
                border: "1px solid #fca5a5",
              }}
            >
              {errorMessage}
            </div>
          )}
          {isLogin ? (
            <>
              <div className="auth-social-row">
                <SocialButton
                  provider="Facebook"
                  icon={
                    <img
                      width="46"
                      height="46"
                      src="https://img.icons8.com/color/48/facebook.png"
                      alt="facebook"
                    />
                  }
                />
                <SocialButton
                  provider="Google"
                  icon={
                    <img
                      width="46"
                      height="46"
                      src="https://img.icons8.com/color/48/google-logo.png"
                      alt="google"
                    />
                  }
                />
              </div>
              <div className="auth-divider">
                <span>hoặc</span>
              </div>
              <Field
                label="Email / Số điện thoại"
                name="account"
                value={loginForm.account}
                onChange={updateLogin}
                placeholder="Nhập email hoặc số điện thoại"
                required
              />
              <label className="auth-field">
                <span>Mật khẩu</span>
                <div className="relative flex-1 w-full">
                  <input
                    name="password"
                    type={showPassword ? "text" : "password"}
                    value={loginForm.password}
                    onChange={updateLogin}
                    placeholder="Nhập mật khẩu"
                    required
                    className="pr-10 w-full"
                    onInvalid={(e) => {
                      if (e.target.validity.valueMissing) {
                        e.target.setCustomValidity(
                          "Vui lòng điền thông tin này.",
                        );
                      } else {
                        e.target.setCustomValidity("");
                      }
                    }}
                    onInput={(e) => e.target.setCustomValidity("")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer p-1 bg-transparent border-0"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={1.5}
                        stroke="currentColor"
                        className="w-5 h-5"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"
                        />
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                        />
                      </svg>
                    ) : (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={1.5}
                        stroke="currentColor"
                        className="w-5 h-5"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.243 4.243L9.88 9.88"
                        />
                      </svg>
                    )}
                  </button>
                </div>
              </label>
              <div className="auth-form-options">
                <label className="auth-check">
                  <input
                    name="remember"
                    type="checkbox"
                    checked={loginForm.remember}
                    onChange={updateLogin}
                  />
                  <span>Nhớ mật khẩu</span>
                </label>
                <button className="auth-link-button" type="button">
                  Quên mật khẩu?
                </button>
              </div>
              <button
                className="auth-submit-button"
                type="submit"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Đang xử lý..." : "Đăng nhập"}
              </button>
              <p className="auth-switch-text">
                Bạn chưa có tài khoản?{" "}
                <button
                  className="auth-link-button"
                  type="button"
                  onClick={() => setIsLogin(false)}
                >
                  ĐĂNG KÝ NGAY
                </button>
              </p>
            </>
          ) : (
            <>
              <Field
                label="Email "
                name="account"
                value={registerForm.account}
                onChange={updateRegister}
                placeholder="Nhập email của bạn"
                required
              />
              <div className="auth-captcha-row">
                <Field
                  label="Mã Captcha"
                  name="captcha"
                  value={registerForm.captcha}
                  onChange={updateRegister}
                  placeholder="Nhập mã captcha"
                  required
                />
                <span className="auth-captcha-code" aria-label="Mã captcha">
                  bt1x
                </span>
              </div>
              <div className="auth-verification-row">
                <Field
                  label="Mã xác thực"
                  name="verificationCode"
                  value={registerForm.verificationCode}
                  onChange={updateRegister}
                  placeholder="Nhập 6 chữ số"
                  maxLength={6}
                  required
                />
                <button className="auth-code-button" type="button">
                  Lấy mã
                </button>
              </div>
              <label className="auth-field">
                <span>Mật khẩu</span>
                <div className="relative flex-1 w-full">
                  <input
                    name="password"
                    type={showPassword ? "text" : "password"}
                    value={registerForm.password}
                    onChange={updateRegister}
                    placeholder="8-32 ký tự"
                    minLength={8}
                    maxLength={32}
                    required
                    className="pr-10 w-full"
                    onInvalid={(e) => {
                      if (e.target.validity.valueMissing) {
                        e.target.setCustomValidity(
                          "Vui lòng điền thông tin này.",
                        );
                      } else if (e.target.validity.tooShort) {
                        e.target.setCustomValidity(
                          `Vui lòng nhập ít nhất ${e.target.minLength} ký tự.`,
                        );
                      } else {
                        e.target.setCustomValidity("");
                      }
                    }}
                    onInput={(e) => e.target.setCustomValidity("")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer p-1 bg-transparent border-0"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={1.5}
                        stroke="currentColor"
                        className="w-5 h-5"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"
                        />
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                        />
                      </svg>
                    ) : (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        strokeWidth={1.5}
                        stroke="currentColor"
                        className="w-5 h-5"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.243 4.243L9.88 9.88"
                        />
                      </svg>
                    )}
                  </button>
                </div>
              </label>
              <Field
                label="Họ tên"
                name="fullName"
                value={registerForm.fullName}
                onChange={updateRegister}
                placeholder="Nhập họ và tên"
                required
              />
              <Field
                label="Số điện thoại"
                name="phone"
                value={registerForm.phone}
                onChange={updateRegister}
                placeholder="Nhập số điện thoại"
                required
              />

              <fieldset className="auth-fieldset">
                <legend>Giới tính</legend>
                <label className="auth-radio">
                  <input
                    type="radio"
                    name="gender"
                    value="Nam"
                    checked={registerForm.gender === "Nam"}
                    onChange={updateRegister}
                  />
                  <span>Nam</span>
                </label>
                <label className="auth-radio">
                  <input
                    type="radio"
                    name="gender"
                    value="Nữ"
                    checked={registerForm.gender === "Nữ"}
                    onChange={updateRegister}
                  />
                  <span>Nữ</span>
                </label>
              </fieldset>

              <div className="auth-birth-fields">
                <label className="auth-field">
                  <span>Ngày sinh</span>
                  <select
                    name="day"
                    value={registerForm.day}
                    onChange={updateRegister}
                    required
                  >
                    <option value="">Ngày</option>
                    {Array.from({ length: 31 }, (_, index) => (
                      <option key={index + 1} value={index + 1}>
                        {index + 1}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="auth-field">
                  <span>&nbsp;</span>
                  <select
                    name="month"
                    value={registerForm.month}
                    onChange={updateRegister}
                    required
                  >
                    <option value="">Tháng</option>
                    {Array.from({ length: 12 }, (_, index) => (
                      <option key={index + 1} value={index + 1}>
                        Tháng {index + 1}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="auth-field">
                  <span>&nbsp;</span>
                  <select
                    name="year"
                    value={registerForm.year}
                    onChange={updateRegister}
                    required
                  >
                    <option value="">Năm</option>
                    {Array.from({ length: 80 }, (_, index) => (
                      <option key={2026 - index} value={2026 - index}>
                        {2026 - index}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="auth-consents">
                <label className="auth-check">
                  <input
                    name="terms"
                    type="checkbox"
                    checked={registerForm.terms}
                    onChange={updateRegister}
                    required
                  />
                  <span>
                    Tôi đã đọc và đồng ý với Điều kiện giao dịch chung và Chính
                    sách bảo mật thông tin của HOOGI
                  </span>
                </label>
                <label className="auth-check">
                  <input
                    name="promotions"
                    type="checkbox"
                    checked={registerForm.promotions}
                    onChange={updateRegister}
                  />
                  <span>Nhận thông tin khuyến mãi qua E-mail</span>
                </label>
                <label className="auth-check">
                  <input
                    name="dataProcessing"
                    type="checkbox"
                    checked={registerForm.dataProcessing}
                    onChange={updateRegister}
                    required
                  />
                  <span>
                    Tôi đồng ý với Chính sách xử lý dữ liệu cá nhân của HOOGI
                  </span>
                </label>
              </div>
              <button
                className="auth-submit-button"
                type="submit"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Đang xử lý..." : "Đăng ký"}
              </button>
              <p className="auth-switch-text">
                Bạn đã có tài khoản?{" "}
                <button
                  className="auth-link-button"
                  type="button"
                  onClick={() => setIsLogin(true)}
                >
                  ĐĂNG NHẬP
                </button>
              </p>
              <div className="auth-divider">
                <span>Đăng nhập nhanh</span>
              </div>
              <div className="auth-social-row">
                <SocialButton
                  provider="Facebook"
                  icon={
                    <img
                      width="36"
                      height="36"
                      src="https://img.icons8.com/color/48/facebook.png"
                      alt="facebook"
                    />
                  }
                />
                <SocialButton
                  provider="Google"
                  icon={
                    <img
                      width="36"
                      height="36"
                      src="https://img.icons8.com/color/48/google-logo.png"
                      alt="google"
                    />
                  }
                />
              </div>
            </>
          )}
        </form>
      </section>
    </div>
  );
}

export default UserAuth;
