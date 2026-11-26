import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { authFetch as fetch } from "../apiFetch";
import { QaForm } from "./Create_ProductQA";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const PRODUCT_QA_API = `${API_URL}/api/admin/product-qa`;

export default function EditProductQA() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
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
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch(`${PRODUCT_QA_API}/${id}`),
      fetch(`${PRODUCT_QA_API}/options`),
    ])
      .then(async ([qaResponse, optionsResponse]) => {
        const [qa, optionsData] = await Promise.all([
          qaResponse.json(),
          optionsResponse.json(),
        ]);
        if (!qaResponse.ok)
          throw new Error(qa.message || "Không thể tải câu hỏi");
        if (!optionsResponse.ok)
          throw new Error(
            optionsData.message || "Không thể tải dữ liệu lựa chọn",
          );
        setOptions(optionsData);
        const isService = Boolean(qa.service_id);
        setTargetType(isService ? "service" : "product");
        setFormData({
          product_id: qa.product_id ?? "",
          service_id: qa.service_id ?? "",
          account_id: qa.account_id ?? "",
          username: qa.username ?? "",
          email: qa.email ?? "",
          phone: qa.phone ?? "",
          question: qa.question ?? "",
          answer: qa.answer ?? "",
          isapproved: qa.isapproved === true || qa.isapproved === 1,
          isactive: qa.isactive !== false && qa.isactive !== 0,
        });
      })
      .catch((error) => setMessage(error.message))
      .finally(() => setLoading(false));
  }, [id]);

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
      const endpoint =
        searchParams.get("reply") === "1"
          ? `${PRODUCT_QA_API}/${id}/reply`
          : `${PRODUCT_QA_API}/${id}`;
      const response = await fetch(endpoint, {
        method: searchParams.get("reply") === "1" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          searchParams.get("reply") === "1"
            ? {
                answer: formData.answer,
                isapproved: formData.isapproved,
                isactive: formData.isactive,
              }
            : formData,
        ),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.message || "Không thể lưu câu hỏi");
      navigate("/admin/product-qa");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-3">Đang tải dữ liệu câu hỏi...</div>;
  return (
    <QaForm
      title={
        searchParams.get("reply") === "1"
          ? "Phản hồi câu hỏi"
          : "Sửa câu hỏi"
      }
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
      submitLabel={
        searchParams.get("reply") === "1" ? "Gửi phản hồi" : "Cập nhật"
      }
    />
  );
}
