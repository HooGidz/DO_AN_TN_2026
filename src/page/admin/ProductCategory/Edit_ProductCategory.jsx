import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { authFetch as fetch } from '../apiFetch';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function EditProductCategory() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [formData, setFormData] = useState({ name: '', description: '', parent_id: '', isactive: true });
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [message, setMessage] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        const loadCategory = async () => {
            try {
                const [response, categoriesResponse] = await Promise.all([
                    fetch(`${API_URL}/api/product-category/${id}`),
                    fetch(`${API_URL}/api/product-category`),
                ]);
                const data = await response.json().catch(() => null);
                const categoryData = await categoriesResponse.json().catch(() => null);
                if (!response.ok) throw new Error(data?.message || 'Không thể tải danh mục sản phẩm');
                if (!categoriesResponse.ok) throw new Error(categoryData?.message || 'Không thể tải danh sách danh mục cha');
                setCategories(Array.isArray(categoryData) ? categoryData : []);
                setFormData({
                    name: data.categoryname ?? data.CategoryName ?? data.name ?? '',
                    description: data.description ?? data.Description ?? '',
                    parent_id: data.parent_id ?? data.parentid ?? '',
                    isactive: data.isactive === true || data.isactive == 1 || data.IsActive == 1,
                });
            } catch (error) {
                setMessage(error.message);
            } finally {
                setLoading(false);
            }
        };

        loadCategory();
    }, [id]);

    const handleChange = (event) => {
        const { name, value, type, checked } = event.target;
        setFormData((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
    };

    const getCategoryId = (category) => category.category_id ?? category.Category_ID;
    const getParentId = (category) => category.parent_id ?? category.parentid ?? category.Parent_ID ?? category.ParentID;
    const descendantIds = new Set();
    const collectDescendants = (parentId) => {
        categories.forEach((category) => {
            if (String(getParentId(category)) === String(parentId)) {
                const categoryId = getCategoryId(category);
                if (descendantIds.has(String(categoryId))) return;
                descendantIds.add(String(categoryId));
                collectDescendants(categoryId);
            }
        });
    };
    collectDescendants(id);
    const parentOptions = categories.filter((category) => {
        const categoryId = String(getCategoryId(category));
        return categoryId !== String(id) && !descendantIds.has(categoryId);
    });

    const handleSubmit = async (event) => {
        event.preventDefault();
        setIsSubmitting(true);
        setMessage('');
        try {
            const response = await fetch(`${API_URL}/api/product-category/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...formData, parent_id: formData.parent_id || null, isactive: formData.isactive ? 1 : 0 }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok) throw new Error(data?.message || 'Không thể cập nhật danh mục sản phẩm');
            navigate('/admin/product-category');
        } catch (error) {
            setMessage(error.message);
        } finally {
            setIsSubmitting(false);
        }
    };

    if (loading) return <div className="p-3">Đang tải danh mục sản phẩm...</div>;

    return (
        <div className="p-3">
            <h1 className="pb-2">Sửa danh mục sản phẩm</h1>
            <div style={{ padding: '0 15px' }}>
                {message && <div className="alert alert-danger" role="alert">{message}</div>}
                <form onSubmit={handleSubmit}>
                    <div className="pb-3">
                        <label htmlFor="name" className="form-label">Tên danh mục</label>
                        <input id="name" name="name" type="text" className="form-control" value={formData.name} onChange={handleChange} required />
                    </div>
                    <div className="pb-3">
                        <label htmlFor="description" className="form-label">Mô tả danh mục</label>
                        <textarea id="description" name="description" className="form-control" rows="2" value={formData.description} onChange={handleChange} />
                    </div>
                    <div className="pb-3">
                        <label htmlFor="parent_id" className="form-label">Danh mục cha</label>
                        <select id="parent_id" name="parent_id" className="form-select" value={formData.parent_id} onChange={handleChange}>
                            <option value="">-- Danh mục gốc --</option>
                            {parentOptions.map((category) => {
                                const categoryId = getCategoryId(category);
                                return <option key={categoryId} value={categoryId}>{category.categoryname ?? category.CategoryName}</option>;
                            })}
                        </select>
                    </div>
                    <div className="pb-3">
                        <input id="isActive" name="isactive" className="form-check-input me-2" type="checkbox" checked={formData.isactive} onChange={handleChange} />
                        <label htmlFor="isActive" className="form-check-label">Hiển thị</label>
                    </div>
                    <div className="d-flex gap-2 mt-3">
                        <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                            {isSubmitting ? 'Đang cập nhật...' : 'Cập nhật danh mục'}
                        </button>
                        <button type="button" className="btn btn-secondary" onClick={() => navigate(-1)}>Quay lại</button>
                    </div>
                </form>
            </div>
        </div>
    );
}