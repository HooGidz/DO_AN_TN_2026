import { useState } from "react";
import { useLocation, useNavigate, Link } from "react-router-dom";
import { saveAdminToken } from "./apiFetch";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function Login() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [remember, setRemember] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);
    try {
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.message || "Đăng nhập không thành công");
      saveAdminToken(result.token, remember);
      navigate(location.state?.from?.pathname || "/admin", { replace: true });
    } catch (error) {
      setErrorMessage(error.message || "Không thể kết nối máy chủ");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="container-xxl">
      <div className="authentication-wrapper authentication-basic container-p-y">
        <div
          className="authentication-inner"
          style={{ maxWidth: "400px", margin: "0 auto" }}
        >
          <div className="card">
            <div className="card-body">
              {/* Logo Sneat */}
              <div className="app-brand justify-content-center mb-4">
                <Link
                  to="/"
                  className="app-brand-link gap-2 text-decoration-none"
                >
                  <span className="app-brand-logo demo">
                    <svg width="25" viewBox="0 0 25 42" version="1.1">
                      <g
                        stroke="none"
                        strokeWidth="1"
                        fill="none"
                        fillRule="evenodd"
                      >
                        <g
                          id="Brand-Logo"
                          transform="translate(-27.000000, -15.000000)"
                        >
                          <g
                            id="Icon"
                            transform="translate(27.000000, 15.000000)"
                          >
                            <g
                              id="Mask"
                              transform="translate(0.000000, 8.000000)"
                            >
                              <use fill="#696cff" href="#path-1"></use>
                            </g>
                          </g>
                        </g>
                      </g>
                    </svg>
                  </span>
                  <span className="app-brand-text demo text-body fw-bolder fs-4">
                    Sneat
                  </span>
                </Link>
              </div>

              <h4 className="mb-2">Chào mừng bạn đến với HOOGI Cosmetic! 👋</h4>
              <p className="mb-4">
                Vui lòng điền thông tin đăng nhập để tiếp tục vào tài khoản của
                bạn.
              </p>

              {/* Thông báo lỗi nếu có */}
              {errorMessage && (
                <div className="alert alert-danger" role="alert">
                  {errorMessage}
                </div>
              )}

              <form
                id="formAuthentication"
                className="mb-3"
                onSubmit={handleSubmit}
              >
                <div className="mb-3">
                  <label htmlFor="email" className="form-label">
                    Email hoặc tên tài khoản
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    id="email"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Email hoặc tên tài khoản"
                    autoFocus
                    required
                  />
                </div>

                <div className="mb-3 form-password-toggle">
                  <div className="d-flex justify-content-between">
                    <label className="form-label" htmlFor="password">
                      Mật khẩu
                    </label>
                    <a href="#!">
                      <small>Quên mật khẩu?</small>
                    </a>
                  </div>
                  <div className="input-group input-group-merge">
                    <input
                      type={showPassword ? "text" : "password"}
                      id="password"
                      className="form-control"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="&#xb7;&#xb7;&#xb7;&#xb7;&#xb7;&#xb7;&#xb7;&#xb7;&#xb7;&#xb7;&#xb7;&#xb7;"
                      required
                    />
                    <span
                      className="input-group-text cursor-pointer"
                      onClick={() => setShowPassword(!showPassword)}
                      style={{ cursor: "pointer" }}
                    >
                      <i
                        className={`bx ${showPassword ? "bx-show" : "bx-hide"}`}
                      ></i>
                    </span>
                  </div>
                </div>

                <div className="mb-3">
                  <div className="form-check">
                    <input
                      className="form-check-input"
                      type="checkbox"
                      id="remember-me"
                      checked={remember}
                      onChange={(event) => setRemember(event.target.checked)}
                    />
                    <label className="form-check-label" htmlFor="remember-me">
                      Nhớ mật khẩu
                    </label>
                  </div>
                </div>

                <div className="mb-3">
                  <button
                    className="btn btn-primary d-grid w-100"
                    type="submit"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Đang xác minh..." : "Đăng nhập"}
                  </button>
                </div>
              </form>

              <p className="text-center">
                <span>Bạn chưa có tài khoản? </span>
                <a href="#!">
                  <span>Tạo tài khoản</span>
                </a>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
