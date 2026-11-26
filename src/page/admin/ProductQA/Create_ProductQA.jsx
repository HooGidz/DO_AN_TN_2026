import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { authFetch as fetch } from "../apiFetch";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const PRODUCT_QA_API = `${API_URL}/api/admin/product-qa`;

export default function CreateProductQA() {
  const navigate = useNavigate();
  const [options, setOptions] = useState({ products: [], services: [], accounts: [] });
  const [targetType, setTargetType] = useState("product");
  const [formData, setFormData] = useState({
    product_id: "",
    service_id: "",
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
    fetch(`${PRODUCT_QA_API}/options`)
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
      const response = await fetch(PRODUCT_QA_API, {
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
      title="Thêm câu hỏi"
      formData={formData}
      options={options}
      targetType={targetType}
      setTargetType={setTargetType}
      setFormData={setFormData}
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
  targetType,
  setTargetType,
  setFormData,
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
          <label className="form-label">Loại liên kết mục</label>
          <div className="d-flex gap-3">
            <div className="form-check">
              <input
                className="form-check-input"
                type="radio"
                name="targetTypeRadio"
                id="qa_target_product"
                value="product"
                checked={targetType === "product"}
                onChange={() => {
                  setTargetType("product");
                  setFormData((c) => ({ ...c, service_id: "" }));
                }}
              />
              <label className="form-check-label" htmlFor="qa_target_product">Sản phẩm</label>
            </div>
            <div className="form-check">
              <input
                className="form-check-input"
                type="radio"
                name="targetTypeRadio"
                id="qa_target_service"
                value="service"
                checked={targetType === "service"}
                onChange={() => {
                  setTargetType("service");
                  setFormData((c) => ({ ...c, product_id: "" }));
                }}
              />
              <label className="form-check-label" htmlFor="qa_target_service">Dịch vụ</label>
            </div>
          </div>
        </div>

        {targetType === "product" ? (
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
              {options.products?.map((product) => (
                <option key={product.product_id} value={product.product_id}>
                  {product.name} (#{product.product_id})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="mb-3">
            <label className="form-label" htmlFor="service_id">
              Dịch vụ
            </label>
            <select
              id="service_id"
              name="service_id"
              className="form-select"
              value={formData.service_id}
              onChange={onChange}
              required
            >
              <option value="">-- Chọn dịch vụ --</option>
              {options.services?.map((service) => (
                <option key={service.service_id} value={service.service_id}>
                  {service.servicename} (#{service.service_id})
                </option>
              ))}
            </select>
          </div>
        )}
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
