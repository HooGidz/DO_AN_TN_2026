import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function EditMenu() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    position: "",
    parent_id: "",
    isactive: true,
  });
  const [allMenus, setAllMenus] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const loadMenu = async () => {
      try {
        const [menuResponse, menusResponse] = await Promise.all([
          fetch(`${API_URL}/api/menu/${id}`),
          fetch(`${API_URL}/api/menu`),
        ]);
        const data = await menuResponse.json().catch(() => null);
        const menus = await menusResponse.json().catch(() => []);
        if (!menuResponse.ok)
          throw new Error(data?.message || "Không thể tải thông tin menu");
        if (!menusResponse.ok)
          throw new Error("Không thể tải danh sách menu cha");
        setAllMenus(Array.isArray(menus) ? menus : []);
        setFormData({
          name: data.name || "",
          description: data.description || "",
          position: data.position ?? "",
          parent_id: data.parent_id ?? "",
          isactive: data.isactive === true || data.isactive === 1,
        });
      } catch (error) {
        setMessage(error.message);
      } finally {
        setLoading(false);
      }
    };
    loadMenu();
  }, [id]);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setFormData((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const getMenuId = (menu) => menu.menu_id ?? menu.Menu_ID;
  const getParentId = (menu) =>
    menu.parent_id ?? menu.parentid ?? menu.Parent_ID ?? menu.ParentID;
  const descendantIds = new Set();
  const collectDescendants = (parentId) => {
    allMenus.forEach((menu) => {
      if (String(getParentId(menu)) === String(parentId)) {
        const childId = getMenuId(menu);
        descendantIds.add(String(childId));
        collectDescendants(childId);
      }
    });
  };
  collectDescendants(id);
  const parentOptions = allMenus.filter((menu) => {
    const menuId = String(getMenuId(menu));
    return menuId !== String(id) && !descendantIds.has(menuId);
  });

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage("");
    try {
      const response = await fetch(`${API_URL}/api/menu/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.name,
          description: formData.description,
          position: formData.position,
          parent_id: formData.parent_id || null,
          isactive: formData.isactive ? 1 : 0,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.message || "Cập nhật menu thất bại");
      navigate("/admin/menu");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) return <div className="p-3">Đang tải dữ liệu menu...</div>;

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Sửa menu</h1>
      </div>
      <div style={{ padding: "0px 15px" }}>
        {message && (
          <div className="alert alert-danger" role="alert">
            {message}
          </div>
        )}
        <form onSubmit={handleSubmit}>
          <div className="pb-3">
            <label htmlFor="name" className="form-label">
              Tên menu
            </label>
            <input
              id="name"
              name="name"
              type="text"
              className="form-control"
              value={formData.name}
              onChange={handleChange}
              required
            />
          </div>
          <div className="pb-3">
            <label htmlFor="description" className="form-label">
              Mô tả
            </label>
            <input
              id="description"
              name="description"
              type="text"
              className="form-control"
              value={formData.description}
              onChange={handleChange}
            />
          </div>
          <div className="pb-3">
            <label htmlFor="position" className="form-label">
              Vị trí
            </label>
            <input
              id="position"
              name="position"
              type="number"
              min="0"
              step="1"
              className="form-control"
              value={formData.position}
              onChange={handleChange}
              required
            />
          </div>
          <div className="pb-3">
            <label htmlFor="parent_id" className="form-label">
              Menu cha
            </label>
            <select
              id="parent_id"
              name="parent_id"
              className="form-select"
              value={formData.parent_id}
              onChange={handleChange}
            >
              <option value="">-- Menu gốc --</option>
              {parentOptions.map((menu) => (
                <option key={getMenuId(menu)} value={getMenuId(menu)}>
                  {menu.name ?? menu.Name}
                </option>
              ))}
            </select>
          </div>
          <div className="pb-3">
            <input
              id="isActiveCheck"
              name="isactive"
              className="form-check-input me-2"
              type="checkbox"
              checked={formData.isactive}
              onChange={handleChange}
            />
            <label className="form-check-label" htmlFor="isActiveCheck">
              Hoạt động
            </label>
          </div>
          <div className="d-flex gap-2 mt-3">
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
              onClick={() => navigate(-1)}
            >
              Quay lại
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
