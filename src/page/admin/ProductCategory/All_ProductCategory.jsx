import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const getCategoryId = (category) => category.category_id ?? category.Category_ID;
const getParentId = (category) => category.parent_id ?? category.parentid ?? category.Parent_ID ?? category.ParentID;
const getCategoryName = (category) => category.categoryname ?? category.CategoryName ?? category.name ?? category.Name;

export default function AllProductCategory() {
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [message, setMessage] = useState('');
    const [messageType, setMessageType] = useState('danger');
    const [expandedCategories, setExpandedCategories] = useState(new Set());

    const categoryTree = useMemo(() => {
        const childrenByParent = new Map();
        const categoryIds = new Set(categories.map((category) => String(getCategoryId(category))));
        const sortByName = (items) => items.sort((first, second) =>
            getCategoryName(first).localeCompare(getCategoryName(second), 'vi')
        );

        categories.forEach((category) => {
            const parentId = getParentId(category);
            const key = parentId === null || parentId === undefined || parentId === 0 || parentId === '0'
                ? 'root'
                : String(parentId);
            const children = childrenByParent.get(key) || [];
            children.push(category);
            childrenByParent.set(key, children);
        });

        childrenByParent.forEach(sortByName);
        const roots = [...(childrenByParent.get('root') || [])];
        categories.forEach((category) => {
            const parentId = getParentId(category);
            if (parentId !== null && parentId !== undefined && !categoryIds.has(String(parentId))) {
                roots.push(category);
            }
        });

        return { childrenByParent, roots: sortByName(roots) };
    }, [categories]);

    useEffect(() => {
        const loadCategories = async () => {
            try {
                const response = await fetch(`${API_URL}/api/product-category`);
                const data = await response.json().catch(() => null);
                if (!response.ok) throw new Error(data?.message || 'Không thể tải danh mục sản phẩm');
                const loadedCategories = Array.isArray(data) ? data : [];
                setCategories(loadedCategories);
                const parentIds = loadedCategories
                    .filter((category) => getParentId(category) !== null && getParentId(category) !== undefined)
                    .map((category) => String(getParentId(category)));
                setExpandedCategories(new Set(parentIds));
            } catch (error) {
                setMessage(error.message);
            } finally {
                setLoading(false);
            }
        };

        loadCategories();
    }, []);

    const handleDelete = async (categoryId) => {
        if (!window.confirm('Bạn có chắc chắn muốn xóa danh mục sản phẩm này không?')) return;

        try {
            const response = await fetch(`${API_URL}/api/product-category/${categoryId}`, { method: 'DELETE' });
            const data = await response.json().catch(() => null);
            if (!response.ok) throw new Error(data?.message || 'Không thể xóa danh mục sản phẩm');
            setCategories((current) => current.filter((category) =>
                String(category.category_id ?? category.Category_ID) !== String(categoryId)
            ));
            setMessageType('success');
            setMessage(data?.message || 'Xóa danh mục sản phẩm thành công');
        } catch (error) {
            setMessageType('danger');
            setMessage(error.message);
        }
    };

    const toggleCategory = (categoryId) => {
        setExpandedCategories((current) => {
            const next = new Set(current);
            const key = String(categoryId);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    const renderCategoryRows = (items, level = 0, rowNumber = { value: 0 }, visited = new Set()) => items.flatMap((category) => {
        const categoryId = getCategoryId(category);
        const categoryKey = String(categoryId);
        if (visited.has(categoryKey)) return [];
        visited.add(categoryKey);

        const children = categoryTree.childrenByParent.get(categoryKey) || [];
        const isExpanded = expandedCategories.has(categoryKey);
        const name = getCategoryName(category);
        const description = category.description ?? category.Description;
        const isActive = category.isactive ?? category.IsActive;
        rowNumber.value += 1;

        const row = (
            <tr key={categoryId}>
                <td>{rowNumber.value}</td>
                <td>
                    <div className="d-flex align-items-center" style={{ paddingLeft: `${level * 28}px` }}>
                        {children.length > 0 ? (
                            <button
                                type="button"
                                className="btn p-0 me-2"
                                style={{ width: '30px', height: '30px', fontSize: '1.25rem' }}
                                onClick={() => toggleCategory(categoryId)}
                                aria-label={isExpanded ? `Thu gọn ${name}` : `Mở rộng ${name}`}
                                aria-expanded={isExpanded}
                            >
                                <i className={`bx ${isExpanded ? 'bx-chevron-down' : 'bx-chevron-right'}`}></i>
                            </button>
                        ) : <span style={{ width: '38px', flexShrink: 0 }} aria-hidden="true" />}
                        {level > 0 && <i className="bx bx-subdirectory-right text-muted me-2" aria-hidden="true"></i>}
                        <strong>{name}</strong>
                    </div>
                </td>
                <td>{description || <span className="text-muted">Chưa có mô tả</span>}</td>
                <td>
                    {isActive == 1 || isActive === true ? (
                        <span className="badge bg-label-primary">Hiển thị</span>
                    ) : (
                        <span className="badge bg-label-danger">Ẩn</span>
                    )}
                </td>
                <td>
                    <div className="dropdown">
                        <button type="button" className="btn p-0 dropdown-toggle hide-arrow" data-bs-toggle="dropdown" aria-label={`Thao tác với ${name}`}>
                            <i className="bx bx-dots-vertical-rounded"></i>
                        </button>
                        <div className="dropdown-menu">
                            <Link to={`/admin/edit-product-category/${categoryId}`} className="dropdown-item">
                                <i className="bx bx-edit-alt me-1"></i>Sửa
                            </Link>
                            <button type="button" className="dropdown-item" onClick={() => handleDelete(categoryId)}>
                                <i className="bx bx-trash me-1"></i>Xóa
                            </button>
                        </div>
                    </div>
                </td>
            </tr>
        );

        return isExpanded
            ? [row, ...renderCategoryRows(children, level + 1, rowNumber, visited)]
            : [row];
    });

    const visibleRows = renderCategoryRows(categoryTree.roots);

    return (
        <div className="p-3">
            <div className="d-flex justify-content-between align-items-center mb-3">
                <h1>Quản lý danh mục sản phẩm</h1>
                <Link to="/admin/create-product-category" className="btn btn-primary">Thêm mới</Link>
            </div>

            {message && <div className={`alert alert-${messageType}`} role="alert">{message}</div>}

            <div className="table-responsive text-nowrap">
                <table className="table text-center">
                    <thead>
                        <tr>
                            <th>STT</th>
                            <th>Danh mục sản phẩm</th>
                            <th>Mô tả</th>
                            <th>Trạng thái</th>
                            <th>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody className="table-border-bottom-0">
                           {loading ? (
                            <tr><td colSpan="5" className="text-center">Đang tải dữ liệu...</td></tr>
                        ) : categories.length === 0 ? (
                            <tr><td colSpan="5" className="text-center">Chưa có danh mục sản phẩm.</td></tr>
                        ) : visibleRows}
                    </tbody>
                </table>
            </div>
        </div>
    );
}