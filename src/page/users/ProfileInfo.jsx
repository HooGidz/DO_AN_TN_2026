import { useCallback, useState, useEffect, useRef, useMemo } from "react";
import { Link } from "react-router-dom";
import Cookies from "js-cookie";
import AccountSidebar from "../../component/AccountSidebar";
import { clearUserAuth, getUserToken } from "../../utils/auth";
import { changePassword } from "../../utils/changePassword";

import RecentlyViewedProducts from "../../component/RecentlyViewedProducts";
const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

function ChangePasswordModal({
  onClose,
  onSubmit,
  onClearError,
  submitting,
  serverError,
}) {
  const [formData, setFormData] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [visiblePasswords, setVisiblePasswords] = useState({});
  const [validationError, setValidationError] = useState("");

  const handleSubmit = (event) => {
    event.preventDefault();
    const { currentPassword, newPassword, confirmPassword } = formData;

    if (!currentPassword || !newPassword || !confirmPassword) {
      setValidationError("Vui lòng nhập đầy đủ các trường.");
      return;
    }
    if (
      newPassword.length < 8 ||
      !/[A-Z]/.test(newPassword) ||
      !/[a-z]/.test(newPassword) ||
      !/\d/.test(newPassword)
    ) {
      setValidationError(
        "Mật khẩu mới cần ít nhất 8 ký tự, gồm chữ hoa, chữ thường và chữ số.",
      );
      return;
    }
    if (newPassword === currentPassword) {
      setValidationError(
        "Mật khẩu mới không được trùng với mật khẩu hiện tại.",
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setValidationError("Xác nhận mật khẩu mới không khớp.");
      return;
    }

    setValidationError("");
    onSubmit(formData);
  };

  const fields = [
    { name: "currentPassword", label: "Mật khẩu hiện tại" },
    { name: "newPassword", label: "Mật khẩu mới" },
    { name: "confirmPassword", label: "Xác nhận mật khẩu mới" },
  ];

  return (
    <div
      className="change-password-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <section
        className="change-password-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-password-title"
      >
        <div className="change-password-modal-header">
          <h2 id="change-password-title">Đổi mật khẩu</h2>
          <button
            type="button"
            className="change-password-close"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng"
          >
            &times;
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="change-password-fields">
            {fields.map(({ name, label }) => (
              <label
                className="change-password-field"
                htmlFor={`change-password-${name}`}
                key={name}
              >
                <span>{label}</span>
                <div className="change-password-input-wrap">
                  <input
                    id={`change-password-${name}`}
                    type={visiblePasswords[name] ? "text" : "password"}
                    value={formData[name]}
                    onChange={(event) => {
                      setFormData((current) => ({
                        ...current,
                        [name]: event.target.value,
                      }));
                      setValidationError("");
                      onClearError();
                    }}
                    autoComplete={
                      name === "currentPassword"
                        ? "current-password"
                        : "new-password"
                    }
                    required
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    className="change-password-visibility"
                    onClick={() =>
                      setVisiblePasswords((current) => ({
                        ...current,
                        [name]: !current[name],
                      }))
                    }
                    aria-label={
                      visiblePasswords[name]
                        ? `Ẩn ${label.toLowerCase()}`
                        : `Hiện ${label.toLowerCase()}`
                    }
                    disabled={submitting}
                  >
                    {visiblePasswords[name] ? (
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A11 11 0 0121 12a11 11 0 01-3.1 4.2M6.2 6.2A11 11 0 003 12a11 11 0 005.4 5.8" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>
              </label>
            ))}
          </div>
          {(validationError || serverError) && (
            <p className="change-password-error" role="alert">
              {validationError || serverError}
            </p>
          )}
          <div className="change-password-actions">
            <button
              type="button"
              className="change-password-cancel"
              onClick={onClose}
              disabled={submitting}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="change-password-submit"
              disabled={submitting}
            >
              {submitting ? "Đang lưu..." : "Lưu thay đổi"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default function ProfileInfoPage() {
  const [user, setUser] = useState({
    fullname: "",
    email: "",
    phone: "",
    gender: "Nam",
  });
  const [initialData, setInitialData] = useState(null);
  const [formData, setFormData] = useState({
    email: "",
    fullname: "",
    gender: "Nam",
    day: "",
    month: "",
    year: "",
    is_receive_promo: false,
    is_agree_policy: true,
    phone: "",
    avatar_url: "",
  });

  const isFormChanged = useMemo(() => {
    if (!initialData) return false;

    return (
      formData.fullname !== initialData.fullname ||
      formData.gender !== initialData.gender ||
      String(formData.day) !== String(initialData.day) ||
      String(formData.month) !== String(initialData.month) ||
      String(formData.year) !== String(initialData.year) ||
      formData.is_receive_promo !== initialData.is_receive_promo ||
      formData.is_agree_policy !== initialData.is_agree_policy ||
      formData.avatar_url !== initialData.avatar_url
    );
  }, [formData, initialData]);
  const [isEditingPhone, setIsEditingPhone] = useState(false);
  const [phoneInput, setPhoneInput] = useState("");
  const [toastMessage, setToastMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [changePasswordError, setChangePasswordError] = useState("");
  const fileInputRef = useRef(null);
  const [avatarFile, setAvatarFile] = useState(null);

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const token = getUserToken();
      if (!token) {
        setErrorMessage("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
        return;
      }

      const res = await fetch(`${API_URL}/api/user/information`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await res.json().catch(() => null);
      if (res.ok && result?.success) {
        const u = result.data || result.user;
        setUser(u);
        setPhoneInput(u.phone || "");
        const initObj = {
          email: u.email || "",
          fullname: u.fullname || "",
          gender: u.gender || "Nam",
          day: String(u.day || ""),
          month: String(u.month || ""),
          year: String(u.year || ""),
          is_receive_promo: u.is_receive_promo === true,
          is_agree_policy: u.is_agree_policy !== false,
          phone: u.phone || "",
          avatar_url: u.avatar_url || "",
        };
        setInitialData(initObj);
        setFormData(initObj);
      } else if (res.status === 401 || res.status === 403) {
        clearUserAuth();
        setErrorMessage("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
      } else {
        setErrorMessage("Không thể tải thông tin tài khoản");
      }
    } catch (err) {
      console.error("Failed to load profile:", err);
      setErrorMessage(err.message || "Không thể tải thông tin tài khoản");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(fetchProfile, 0);
    return () => clearTimeout(timer);
  }, [fetchProfile]);

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    setUser((current) => ({
      ...current,
      avatar_url: previewUrl,
    }));
    setFormData((current) => ({
      ...current,
      avatar_url: previewUrl,
    }));
    setAvatarFile(file);
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const token = getUserToken();
      if (!token) {
        setErrorMessage("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
        return;
      }
      const updatePayload = {
        fullname: formData.fullname || user.fullname || "",
        gender: formData.gender || user.gender || "Nam",
        day: formData.day || user.day || "",
        month: formData.month || user.month || "",
        year: formData.year || user.year || "",
        is_receive_promo: formData.is_receive_promo,
        is_agree_policy: formData.is_agree_policy,
        phone: formData.phone ?? user.phone ?? "",
        avatar_url: formData.avatar_url ?? user.avatar_url ?? "",
      };
      const body = new FormData();
      Object.entries(updatePayload).forEach(([key, value]) => {
        if (key !== "avatar_url" || value) body.append(key, String(value));
      });
      if (avatarFile) body.append("avatar", avatarFile);

      const res = await fetch(`${API_URL}/api/user/information`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body,
      });

      if (res.ok) {
        const result = await res.json();
        const updatedUser = result.data || result.user;
        setUser(updatedUser);
        const newObj = {
          email: updatedUser.email || "",
          fullname: updatedUser.fullname || "",
          gender: updatedUser.gender || "Nam",
          day: String(updatedUser.day || ""),
          month: String(updatedUser.month || ""),
          year: String(updatedUser.year || ""),
          is_receive_promo: updatedUser.is_receive_promo === true,
          is_agree_policy: updatedUser.is_agree_policy !== false,
          phone: updatedUser.phone || "",
          avatar_url: updatedUser.avatar_url || "",
        };
        setInitialData(newObj);
        setFormData(newObj);
        setAvatarFile(null);
        Cookies.set("HOOGI_user", JSON.stringify(updatedUser), {
          expires: 1 / 24,
          path: "/",
          sameSite: "Lax",
        });
        setToastMessage("Cập nhật thông tin thành công!");
        setTimeout(() => setToastMessage(""), 3000);
      } else if (res.status === 401 || res.status === 403) {
        clearUserAuth();
        setErrorMessage("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
      } else {
        setErrorMessage("Không thể cập nhật thông tin tài khoản");
      }
    } catch (err) {
      console.error("Failed to update profile:", err);
      setErrorMessage(err.message || "Không thể cập nhật thông tin tài khoản");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSavePhone = async () => {
    const phoneRegex = /^(0[35789])[0-9]{8,9}$/;
    if (!phoneRegex.test(phoneInput)) {
      setErrorMessage(
        "Số điện thoại không hợp lệ (phải có 10-11 chữ số và bắt đầu bằng 03, 05, 07, 08 hoặc 09).",
      );
      return;
    }
    setErrorMessage("");
    setSubmitting(true);
    try {
      const token = getUserToken();
      if (!token) {
        setErrorMessage("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
        return;
      }
      const res = await fetch(`${API_URL}/api/user/information`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ phone: phoneInput }),
      });
      const result = await res.json().catch(() => null);
      if (res.ok && result?.success) {
        const updatedUser = result.data || result.user;
        setUser(updatedUser);
        setPhoneInput(updatedUser.phone || "");
        Cookies.set("HOOGI_user", JSON.stringify(updatedUser), {
          expires: 1 / 24,
          path: "/",
          sameSite: "Lax",
        });
        setToastMessage("Cập nhật số điện thoại thành công!");
        setIsEditingPhone(false);
        setTimeout(() => setToastMessage(""), 3000);
      } else if (res.status === 401 || res.status === 403) {
        clearUserAuth();
        setErrorMessage("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
      } else {
        setErrorMessage(result?.message || "Không thể cập nhật số điện thoại");
      }
    } catch (err) {
      console.error("Failed to update phone:", err);
      setErrorMessage(err.message || "Không thể cập nhật số điện thoại");
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePassword = async (passwordData) => {
    setIsChangingPassword(true);
    setChangePasswordError("");
    try {
      await changePassword(passwordData);
      setIsChangePasswordOpen(false);
      setToastMessage("Cập nhật mật khẩu thành công!");
      setTimeout(() => setToastMessage(""), 3000);
    } catch (err) {
      console.error("Failed to change password:", err);
      setChangePasswordError(err.message || "Không thể cập nhật mật khẩu");
    } finally {
      setIsChangingPassword(false);
    }
  };

  if (loading) return <div className="profile-page-layout">Loading...</div>;

  return (
    <div className="profile-page-layout">
      <div className="user-address-breadcrumb">
        <Link to="/">Trang chủ</Link>
        <span className="breadcrumb-sep">
          <img
            width="10"
            height="10"
            src="https://img.icons8.com/ios-filled/50/forward--v1.png"
            alt="forward"
          />
        </span>
        <span className="breadcrumb-current">Thông tin tài khoản</span>
      </div>

      <div className="profile-page-container">
        <div className="profile-page-sidebar-col">
          <AccountSidebar />
        </div>

        <main className="profile-page-main-col">
          {toastMessage && <div className="profile-toast">{toastMessage}</div>}
          {errorMessage && <div className="profile-toast">{errorMessage}</div>}

          <div className="profile-card">
            <div className="profile-form-column">
              <h2 className="profile-card-title">Thông tin tài khoản</h2>

              <div className="profile-avatar-group">
                <div className="profile-avatar-wrapper">
                  {user.avatar_url ? (
                    <img
                      src={
                        user.avatar_url.startsWith("http") ||
                        user.avatar_url.startsWith("blob:")
                          ? user.avatar_url
                          : `${API_URL}${user.avatar_url}`
                      }
                      alt="Avatar"
                      className="profile-avatar-img"
                    />
                  ) : (
                    <span className="profile-avatar-placeholder">👤</span>
                  )}
                </div>
                <button
                  type="button"
                  className="profile-avatar-upload-btn"
                  onClick={() =>
                    fileInputRef.current && fileInputRef.current.click()
                  }
                >
                  Tải ảnh của bạn
                </button>
                <input
                  type="file"
                  ref={fileInputRef}
                  style={{ display: "none" }}
                  accept="image/*"
                  onChange={handleFileChange}
                />
              </div>
              <form onSubmit={handleUpdate}>
                <div className="profile-input-group">
                  <input
                    type="text"
                    className="profile-input"
                    disabled
                    value={user.email}
                  />
                  <span className="profile-input-icon">
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                      <polyline points="14 2 14 8 20 8"></polyline>
                      <line x1="16" y1="13" x2="8" y2="13"></line>
                      <line x1="16" y1="17" x2="8" y2="17"></line>
                      <polyline points="10 9 9 9 8 9"></polyline>
                    </svg>
                  </span>
                </div>
                <div className="profile-input-group">
                  <input
                    type="text"
                    className="profile-input"
                    value={formData.fullname}
                    onChange={(e) =>
                      setFormData({ ...formData, fullname: e.target.value })
                    }
                  />
                  <span className="profile-input-icon">
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                      <circle cx="12" cy="7" r="4"></circle>
                    </svg>
                  </span>
                </div>

                <div className="profile-gender-row">
                  {["Không xác định", "Nam", "Nữ"].map((g) => (
                    <label key={g} className="profile-radio-label">
                      <input
                        type="radio"
                        checked={formData.gender === g}
                        onChange={() => setFormData({ ...formData, gender: g })}
                      />
                      {g}
                    </label>
                  ))}
                </div>

                <div className="profile-birthday-section">
                  <label className="profile-section-label">
                    Ngày sinh (Không bắt buộc)
                  </label>
                  <div className="profile-birthday-selects">
                    <select
                      className="profile-select"
                      value={formData.day}
                      onChange={(e) =>
                        setFormData({ ...formData, day: e.target.value })
                      }
                    >
                      <option value="">Ngày</option>
                      {[...Array(31)].map((_, i) => (
                        <option key={i + 1} value={i + 1}>
                          {i + 1}
                        </option>
                      ))}
                    </select>
                    <select
                      className="profile-select"
                      value={formData.month}
                      onChange={(e) =>
                        setFormData({ ...formData, month: e.target.value })
                      }
                    >
                      <option value="">Tháng</option>
                      {[...Array(12)].map((_, i) => (
                        <option key={i + 1} value={i + 1}>
                          {i + 1}
                        </option>
                      ))}
                    </select>
                    <select
                      className="profile-select"
                      value={formData.year}
                      onChange={(e) =>
                        setFormData({ ...formData, year: e.target.value })
                      }
                    >
                      <option value="">Năm</option>
                      {[...Array(100)].map((_, i) => (
                        <option key={2026 - i} value={2026 - i}>
                          {2026 - i}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="profile-checkbox-group">
                  <label className="profile-checkbox-label">
                    <input
                      type="checkbox"
                      checked={formData.is_receive_promo}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          is_receive_promo: e.target.checked,
                        })
                      }
                    />
                    Nhận thông tin khuyến mãi qua e-mail
                  </label>
                  <label className="profile-checkbox-label">
                    <input
                      type="checkbox"
                      checked={formData.is_agree_policy}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          is_agree_policy: e.target.checked,
                        })
                      }
                    />
                    Tôi đồng ý với{" "}
                    <Link to="/policy" className="profile-link-green">
                      Chính sách xử lý dữ liệu cá nhân của HOOGI
                    </Link>
                  </label>
                </div>

                <button
                  type="submit"
                  className={`profile-submit-btn btn-submit-profile ${!isFormChanged ? "disabled" : ""}`}
                  disabled={!isFormChanged || submitting}
                >
                  {submitting ? "Đang lưu..." : "Cập nhật"}
                </button>
              </form>
            </div>

            <div className="profile-details-column">
              <div className="profile-detail-block">
                <h3 className="profile-detail-block-title">
                  Số điện thoại và Email
                </h3>
                <div className="profile-detail-row">
                  <div className="profile-detail-left">
                    <span className="profile-detail-icon">
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path>
                      </svg>
                    </span>
                    {isEditingPhone ? (
                      <div className="profile-phone-edit-wrapper">
                        <input
                          type="text"
                          className="profile-phone-input"
                          value={phoneInput}
                          onChange={(e) => {
                            const val = e.target.value.replace(/\D/g, "");
                            if (val.length <= 11) {
                              setPhoneInput(val);
                            }
                          }}
                          maxLength={11}
                          placeholder="Số điện thoại"
                        />
                      </div>
                    ) : (
                      <div className="profile-detail-texts">
                        <span className="profile-detail-label">
                          Số điện thoại
                        </span>
                        <span className="profile-detail-value">
                          {user.phone || "Chưa cập nhật"}
                        </span>
                      </div>
                    )}
                  </div>
                  {isEditingPhone ? (
                    <div className="profile-phone-actions">
                      <button
                        type="button"
                        className="profile-phone-save-btn"
                        onClick={handleSavePhone}
                        disabled={submitting}
                      >
                        {submitting ? "Đang lưu..." : "Lưu"}
                      </button>
                      <button
                        type="button"
                        className="profile-phone-cancel-btn"
                        onClick={() => {
                          setPhoneInput(user.phone || "");
                          setIsEditingPhone(false);
                          setErrorMessage("");
                        }}
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="profile-action-pill"
                      onClick={() => {
                        setPhoneInput(user.phone || "");
                        setIsEditingPhone(true);
                        setErrorMessage("");
                      }}
                    >
                      Cập nhật
                    </button>
                  )}
                </div>
                <div className="profile-detail-row">
                  <div className="profile-detail-left">
                    <span className="profile-detail-icon">
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
                        <polyline points="22,6 12,13 2,6"></polyline>
                      </svg>
                    </span>
                    <div className="profile-detail-texts">
                      <span className="profile-detail-label">Email</span>
                      <span className="profile-detail-value">{user.email}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="profile-detail-block">
                <h3 className="profile-detail-block-title">Bảo mật</h3>
                <div className="profile-detail-row">
                  <div className="profile-detail-left">
                    <span className="profile-detail-icon">
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <rect
                          x="3"
                          y="11"
                          width="18"
                          height="11"
                          rx="2"
                          ry="2"
                        ></rect>
                        <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                      </svg>
                    </span>
                    <span className="profile-detail-value">Đổi mật khẩu</span>
                  </div>
                  <button
                    type="button"
                    className="profile-action-pill"
                    onClick={() => {
                      setChangePasswordError("");
                      setIsChangePasswordOpen(true);
                    }}
                  >
                    Cập nhật
                  </button>
                </div>
              </div>

              <div className="profile-detail-block">
                <h3 className="profile-detail-block-title">
                  Liên kết mạng xã hội
                </h3>
                <div className="profile-detail-row">
                  <div className="profile-detail-left">
                    <span className="profile-detail-icon">
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="#1877f2"
                      >
                        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                      </svg>
                    </span>
                    <span className="profile-detail-value">Facebook</span>
                  </div>
                  <button className="profile-action-pill">Cập nhật</button>
                </div>
                <div className="profile-detail-row">
                  <div className="profile-detail-left">
                    <span className="profile-detail-icon">
                      <svg width="20" height="20" viewBox="0 0 24 24">
                        <path
                          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                          fill="#4285F4"
                        />
                        <path
                          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                          fill="#34A853"
                        />
                        <path
                          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                          fill="#FBBC05"
                        />
                        <path
                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 12-4.53z"
                          fill="#EA4335"
                        />
                      </svg>
                    </span>
                    <span className="profile-detail-value">Google</span>
                  </div>
                  <button className="profile-action-pill is-success">
                    Đã cập nhật
                  </button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
      {/* SẢN PHẨM ĐÃ XEM GẦN ĐÂY */}
      <div className="account-card" style={{ marginTop: "20px" }}>
        <RecentlyViewedProducts />
      </div>
      {isChangePasswordOpen && (
        <ChangePasswordModal
          onClose={() => {
            if (!isChangingPassword) {
              setIsChangePasswordOpen(false);
              setChangePasswordError("");
            }
          }}
          onSubmit={handleChangePassword}
          onClearError={() => setChangePasswordError("")}
          submitting={isChangingPassword}
          serverError={changePasswordError}
        />
      )}
    </div>
  );
}
