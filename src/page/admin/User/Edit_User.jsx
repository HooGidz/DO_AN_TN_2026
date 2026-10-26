import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const today = new Date();
const MAX_BIRTHDAY = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

export default function EditUser() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    username: "",
    password: "",
    fullname: "",
    phone: "",
    email: "",
    gender: "Nam",
    birthday: "",
    role_id: "",
    isactive: true,
  });
  const [roles, setRoles] = useState([]);
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`${API_URL}/api/user/${id}`),
      fetch(`${API_URL}/api/user/roles`),
    ])
      .then(async ([userResponse, rolesResponse]) => {
        const [user, roleData] = await Promise.all([
          userResponse.json().catch(() => null),
          rolesResponse.json().catch(() => null),
        ]);
        if (!userResponse.ok)
          throw new Error(user?.message || "Không thể tải thông tin tài khoản");
        if (!rolesResponse.ok)
          throw new Error(
            roleData?.message || "Không thể tải danh sách vai trò",
          );
        if (!active) return;
        setForm({
          username: user.username ?? user.Username ?? "",
          password: "",
          fullname: user.fullname ?? user.FullName ?? "",
          phone: user.phone ?? user.Phone ?? "",
          email: user.email ?? user.Email ?? "",
          gender: user.gender ?? user.Gender ?? "Nam",
          birthday: (user.birthday ?? user.Birthday ?? "")
            .toString()
            .slice(0, 10),
          role_id: user.role_id ?? user.Role_ID ?? "",
          isactive:
            (user.isactive ?? user.IsActive) === true ||
            Number(user.isactive ?? user.IsActive) === 1,
        });
        setRoles(Array.isArray(roleData) ? roleData : []);
        const avatar = user.avatar ?? user.Avatar;
        if (avatar)
          setPreview(
            avatar.startsWith("/")
              ? `${API_URL}${avatar}`
              : `${API_URL}/media/account/${avatar}`,
          );
      })
      .catch((error) => {
        if (active) setMessage(error.message);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
  };
  const handleImageChange = (event) => {
    const file = event.target.files?.[0] ?? null;
    setImage(file);
    if (file) setPreview(URL.createObjectURL(file));
  };
  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage("");
    try {
      const body = new FormData();
      Object.entries(form).forEach(([key, value]) =>
        body.append(key, key === "isactive" ? (value ? "1" : "0") : value),
      );
      if (image) body.append("image", image);
      const response = await fetch(`${API_URL}/api/user/${id}`, {
        method: "PUT",
        body,
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.message || "Không thể cập nhật tài khoản");
      navigate("/admin/users");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading)
    return <div className="p-3">Đang tải thông tin tài khoản...</div>;

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Sửa thông tin tài khoản</h1>
      </div>
      {message && (
        <div className="alert alert-danger" role="alert">
          {message}
        </div>
      )}
      <form onSubmit={handleSubmit}>
        <div className="row">
          <div className="col-md-6 pb-3">
            <label htmlFor="username" className="form-label">
              Tên tài khoản
            </label>
            <input
              id="username"
              name="username"
              className="form-control"
              value={form.username}
              onChange={handleChange}
              autoComplete="username"
              required
            />
          </div>
          <div className="col-md-6 pb-3">
            <label htmlFor="password" className="form-label">
              Mật khẩu mới
            </label>
            <input
              id="password"
              name="password"
              type="password"
              className="form-control"
              value={form.password}
              onChange={handleChange}
              autoComplete="new-password"
              placeholder="Để trống nếu không đổi"
            />
          </div>
          <div className="col-md-6 pb-3">
            <label htmlFor="fullname" className="form-label">
              Tên đầy đủ
            </label>
            <input
              id="fullname"
              name="fullname"
              className="form-control"
              value={form.fullname}
              onChange={handleChange}
              required
            />
          </div>
          <div className="col-md-6 pb-3">
            <label htmlFor="phone" className="form-label">
              Số điện thoại
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              className="form-control"
              value={form.phone}
              onChange={handleChange}
            />
          </div>
          <div className="col-md-6 pb-3">
            <label htmlFor="email" className="form-label">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              className="form-control"
              value={form.email}
              onChange={handleChange}
            />
          </div>
          <div className="col-md-6 pb-3">
            <label htmlFor="birthday" className="form-label">
              Ngày sinh
            </label>
            <input
              id="birthday"
              name="birthday"
              type="date"
              lang="vi"
              max={MAX_BIRTHDAY}
              aria-describedby="birthday-help"
              className="form-control"
              value={form.birthday}
              onChange={handleChange}
            />
            <div id="birthday-help" className="form-text">
              Chọn ngày trên lịch hoặc nhập ngày sinh; không chọn ngày trong
              tương lai.
            </div>
            <div className="col-md-6 pb-3">
              <span className="form-label d-block">Giới tính</span>
              <div className="d-flex gap-3 pt-2">
                <label className="form-check">
                  <input
                    name="gender"
                    type="radio"
                    value="Nam"
                    className="form-check-input"
                    checked={form.gender === "Nam"}
                    onChange={handleChange}
                  />
                  <span className="form-check-label">Nam</span>
                </label>
                <label className="form-check">
                  <input
                    name="gender"
                    type="radio"
                    value="Nữ"
                    className="form-check-input"
                    checked={form.gender === "Nữ"}
                    onChange={handleChange}
                  />
                  <span className="form-check-label">Nữ</span>
                </label>
              </div>
            </div>
          </div>
          <div className="col-md-6 pb-3">
            <label htmlFor="role_id" className="form-label">
              Vai trò
            </label>
            <select
              id="role_id"
              name="role_id"
              className="form-select"
              value={form.role_id}
              onChange={handleChange}
              required
            >
              <option value="">Chọn vai trò</option>
              {roles.map((role) => (
                <option key={role.role_id} value={role.role_id}>
                  {role.rolename ?? role.RoleName}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-6 pb-3">
            <label htmlFor="image" className="form-label">
              Ảnh đại diện
            </label>
            <input
              id="image"
              name="image"
              type="file"
              accept="image/*"
              className="form-control"
              onChange={handleImageChange}
            />
            {preview && (
              <img
                src={preview}
                alt="Ảnh đại diện"
                className="mt-2 rounded"
                width="100"
                height="100"
                style={{ objectFit: "cover" }}
              />
            )}
          </div>
          <div className="col-12 pb-3">
            <div className="form-check">
              <input
                id="isactive"
                name="isactive"
                type="checkbox"
                className="form-check-input"
                checked={form.isactive}
                onChange={handleChange}
              />
              <label htmlFor="isactive" className="form-check-label">
                Hoạt động
              </label>
            </div>
          </div>
        </div>
        <div className="d-flex gap-2 mt-2">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Đang cập nhật..." : "Cập nhật"}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate("/admin/users")}
          >
            Quay lại
          </button>
        </div>
      </form>
    </div>
  );
}
