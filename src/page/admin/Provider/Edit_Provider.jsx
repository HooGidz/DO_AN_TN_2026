import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { authFetch as fetch } from '../apiFetch';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function EditProvider() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        name: '', address: '', phone: '', email: '', description: '', status: true,
    });
    const [loading, setLoading] = useState(true);
    const [message, setMessage] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        const loadProvider = async () => {
            try {
                const response = await fetch(`${API_URL}/api/provider/${id}`);
                const data = await response.json().catch(() => null);
                if (!response.ok) throw new Error(data?.message || 'Không thể tải nhà cung cấp');
                setFormData({
                    name: data.providername ?? data.ProviderName ?? '',
                    address: data.address ?? data.Address ?? '',
                    phone: data.phone ?? data.Phone ?? '',
                    email: data.email ?? data.Email ?? '',
                    description: data.description ?? data.Description ?? '',
                    status: data.status === true || data.status == 1 || data.Status == 1,
                });
            } catch (error) {
                setMessage(error.message);
            } finally {
                setLoading(false);
            }
        };

        loadProvider();
    }, [id]);

    const handleChange = (event) => {
        const { name, value } = event.target;
        setFormData((current) => ({ ...current, [name]: name === 'status' ? value === '1' : value }));
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setIsSubmitting(true);
        setMessage('');
        try {
            const response = await fetch(`${API_URL}/api/provider/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...formData, status: formData.status ? 1 : 0 }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok) throw new Error(data?.message || 'Không thể cập nhật nhà cung cấp');
            navigate('/admin/provider');
        } catch (error) {
            setMessage(error.message);
        } finally {
            setIsSubmitting(false);
        }
    };

    if (loading) return <div className="p-3">Đang tải nhà cung cấp...</div>;

    return (
        <div className="p-3">
            <h1 className="pb-2">Sửa nhà cung cấp</h1>
            <div style={{ padding: '0 15px' }}>
                {message && <div className="alert alert-danger" role="alert">{message}</div>}
                <form onSubmit={handleSubmit}>
                    <div className="pb-3">
                        <label htmlFor="name" className="form-label">Tên nhà cung cấp</label>
                        <input id="name" name="name" type="text" className="form-control" value={formData.name} onChange={handleChange} required />
                    </div>
                    <div className="pb-3">
                        <label htmlFor="address" className="form-label">Địa chỉ</label>
                        <input id="address" name="address" type="text" className="form-control" value={formData.address} onChange={handleChange} />
                    </div>
                    <div className="pb-3">
                        <label htmlFor="phone" className="form-label">Số điện thoại</label>
                        <input id="phone" name="phone" type="tel" className="form-control" value={formData.phone} onChange={handleChange} />
                    </div>
                    <div className="pb-3">
                        <label htmlFor="email" className="form-label">Email</label>
                        <input id="email" name="email" type="email" className="form-control" value={formData.email} onChange={handleChange} />
                    </div>
                    <div className="pb-3">
                        <label htmlFor="description" className="form-label">Mô tả</label>
                        <textarea id="description" name="description" className="form-control" rows="3" value={formData.description} onChange={handleChange} />
                    </div>
                    <div className="pb-3">
                        <label htmlFor="status" className="form-label">Trạng thái</label>
                        <select id="status" name="status" className="form-select" value={formData.status ? '1' : '0'} onChange={handleChange}>
                            <option value="1">Hợp tác</option>
                            <option value="0">Ngừng hợp tác</option>
                        </select>
                    </div>
                    <div className="d-flex gap-2 mt-3">
                        <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                            {isSubmitting ? 'Đang cập nhật...' : 'Cập nhật nhà cung cấp'}
                        </button>
                        <button type="button" className="btn btn-secondary" onClick={() => navigate(-1)}>Quay lại</button>
                    </div>
                </form>
            </div>
        </div>
    );
}
