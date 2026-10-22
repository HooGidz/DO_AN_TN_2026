import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { authFetch as fetch } from "../apiFetch";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function CreateProductQA() {
  const navigate = useNavigate();
  const [options, setOptions] = useState({ products: [], accounts: [] });
  const [formData, setFormData] = useState({
    product_id: "",
    account_id: "",
    username: "",
    email: "",
    phone: "",
    question: "",
    answer: "",
    isapproved: false,
    isactive: true,
  });
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch(`${API_URL}/api/product-qa/options`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.message || "Không thể tải dữ liệu lựa chọn");
        setOptions(data);
      })
      .catch((error) => setMessage(error.message));
  }, []);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setFormData((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/product-qa`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.message || "Không thể thêm câu hỏi");
      navigate("/admin/product-qa");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <QaForm
      title="Thêm câu hỏi sản phẩm"
      formData={formData}
      options={options}
      message={message}
      saving={saving}
      onChange={handleChange}
      onSubmit={handleSubmit}
      onBack={() => navigate(-1)}
      submitLabel="Thêm câu hỏi"
    />
  );
}

export function QaForm({
  title,
  formData,
  options,
  message,
  saving,
  onChange,
  onSubmit,
  onBack,
  submitLabel,
}) {
  return (
    <div className="p-3">
      <h1 className="pb-2">{title}</h1>
      {message && <div className="alert alert-danger">{message}</div>}
      <form onSubmit={onSubmit}>
        <div className="mb-3">
          <label className="form-label" htmlFor="product_id">
            Sản phẩm
          </label>
          <select
            id="product_id"
            name="product_id"
            className="form-select"
            value={formData.product_id}
            onChange={onChange}
            required
          >
            <option value="">-- Chọn sản phẩm --</option>
            {options.products.map((product) => (
              <option key={product.product_id} value={product.product_id}>
                {product.name} (#{product.product_id})
              </option>
            ))}
          </select>
        </div>
        <div className="row">
          <div className="col-md-6 mb-3">
            <label className="form-label" htmlFor="account_id">
              Tài khoản
            </label>
            <select
              id="account_id"
              name="account_id"
              className="form-select"
              value={formData.account_id}
              onChange={onChange}
              required
            >
              <option value="">-- Chọn tài khoản --</option>
              {options.accounts.map((account) => (
                <option key={account.account_id} value={account.account_id}>
                  {account.fullname || account.username} (
                  {account.email || account.username})
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-6 mb-3">
            <label className="form-label" htmlFor="username">
              Tên người hỏi
            </label>
            <input
              id="username"
              name="username"
              className="form-control"
              value={formData.username}
              onChange={onChange}
            />
          </div>
        </div>
        <div className="row">
          <div className="col-md-6 mb-3">
            <label className="form-label" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              className="form-control"
              value={formData.email}
              onChange={onChange}
            />
          </div>
          <div className="col-md-6 mb-3">
            <label className="form-label" htmlFor="phone">
              Số điện thoại
            </label>
            <input
              id="phone"
              name="phone"
              className="form-control"
              value={formData.phone}
              onChange={onChange}
            />
          </div>
        </div>
        <div className="mb-3">
          <label className="form-label" htmlFor="question">
            Nội dung câu hỏi
          </label>
          <textarea
            id="question"
            name="question"
            className="form-control"
            rows="4"
            value={formData.question}
            onChange={onChange}
            required
          />
        </div>
        <div className="mb-3">
          <label className="form-label" htmlFor="answer">
            Phản hồi
          </label>
          <textarea
            id="answer"
            name="answer"
            className="form-control"
            rows="4"
            value={formData.answer}
            onChange={onChange}
          />
        </div>
        <div className="pb-3">
            <input
              id="isActiveCheck"
              name="isactive"
              className="form-check-input me-2"
              type="checkbox"
              checked={formData.isactive}
              onChange={onChange}
            />
            <label className="form-check-label" htmlFor="isActiveCheck">
              Hiển thị
            </label>
        </div>
        <div className="d-flex gap-2">
          <button className="btn btn-primary" disabled={saving}>
            {saving ? "Đang lưu..." : submitLabel}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onBack}>
            Quay lại
          </button>
        </div>
      </form>
    </div>
  );
}
