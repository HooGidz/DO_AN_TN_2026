import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function AllProductReview() {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/api/product-review`)
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.message || 'Không thể tải danh sách đánh giá');
        return data;
      })
      .then((data) => { if (active) setReviews(Array.isArray(data) ? data : []); })
      .catch((error) => { if (active) setMessage(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const handleDelete = async (reviewId) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa đánh giá này không?')) return;
    try {
      const response = await fetch(`${API_URL}/api/product-review/${reviewId}`, { method: 'DELETE' });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message || 'Xóa đánh giá thất bại');
      setReviews((current) => current.filter((item) => String(item.review_id) !== String(reviewId)));
    } catch (error) {
      window.alert(error.message);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Quản lý đánh giá sản phẩm</h1>
        <Link to="/admin/create-product-review" className="btn btn-primary">Thêm đánh giá</Link>
      </div>
      {message && <div className="alert alert-danger" role="alert">{message}</div>}
      <div className="table-responsive">
        <table className="table text-center align-middle">
          <thead>
            <tr>
              <th>STT</th>
              <th>Sản phẩm</th>
              <th>Người đánh giá</th>
              <th>Nội dung</th>
              <th>Phản hồi</th>
              <th>Điểm</th>
              <th>Ngày tạo</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="9" className="text-center">Đang tải dữ liệu...</td></tr>
            ) : reviews.length === 0 ? (
              <tr><td colSpan="9" className="text-center">Chưa có đánh giá.</td></tr>
            ) : reviews.map((review, index) => (
              <tr key={review.review_id}>
                <td>{index + 1}</td>
                <td>{review.product_name || `Sản phẩm #${review.product_id}`}</td>
                <td>{review.name}</td>
                <td className="text-wrap" style={{ minWidth: '220px', maxWidth: '360px' }}>{review.detail}</td>
                <td className="text-wrap" style={{ minWidth: '180px', maxWidth: '300px' }}>{review.reply || '—'}</td>
                <td>{Number(review.star).toFixed(1)}</td>
                <td>{review.createddate ? new Date(review.createddate).toLocaleString('vi-VN') : '—'}</td>
                <td>{review.isactive ? <span className="badge bg-label-primary">Hiển thị</span> : <span className="badge bg-label-secondary">Ẩn</span>}</td>
                <td>
                  <div className="d-flex justify-content-center gap-2">
                    <Link to={`/admin/edit-product-review/${review.review_id}`} className="btn btn-sm btn-outline-primary">Sửa</Link>
                    <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => handleDelete(review.review_id)}>Xóa</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}