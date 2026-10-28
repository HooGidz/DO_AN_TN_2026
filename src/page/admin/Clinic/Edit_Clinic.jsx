import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import RichTextEditor from '../../../component/RichTextEditor';

import { authFetch as fetch } from '../apiFetch';

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const categoryId = (item) => item.category_id ?? item.Category_ID;
const categoryName = (item) => item.categoryname ?? item.CategoryName ?? item.name ?? item.Name;

export default function EditClinicService() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    category_id: '',
    servicecode: '',
    servicename: '',
    subtitle: '',
    price: '',
    pricesale: '',
    sessions: '',
    duration: '',
    badgetext: '',
    star: '5',
    bookingcount: '0',
    description: '',
    technologydetail: '',
    isfeatured: false,
    isactive: true,
  });

  const [categories, setCategories] = useState([]);
  const [image, setImage] = useState(null);
  const [previewImage, setPreviewImage] = useState('');
  const [subImages, setSubImages] = useState([]);
  const [previewSubImages, setPreviewSubImages] = useState([]);
  const [existingSubImages, setExistingSubImages] = useState([]);
  const [deletedSubImageIds, setDeletedSubImageIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [catRes, clinicRes] = await Promise.all([
          fetch(`${API_URL}/api/clinic-category`),
          fetch(`${API_URL}/api/clinic/${id}`)
        ]);

        const catData = await catRes.json();
        const clinicData = await clinicRes.json();

        if (!catRes.ok) throw new Error(catData?.message || 'Không thể tải danh mục phòng khám');
        if (!clinicRes.ok) throw new Error(clinicData?.message || 'Không thể tải thông tin dịch vụ khám');

        setCategories(Array.isArray(catData) ? catData : []);

        setFormData({
          category_id: clinicData.category_id ?? clinicData.Category_ID ?? '',
          servicecode: clinicData.servicecode || clinicData.ServiceCode || '',
          servicename: clinicData.servicename || clinicData.ServiceName || '',
          subtitle: clinicData.subtitle || clinicData.Subtitle || '',
          price: clinicData.price !== undefined && clinicData.price !== null ? clinicData.price : '',
          pricesale: clinicData.pricesale !== undefined && clinicData.pricesale !== null ? clinicData.pricesale : '',
          sessions: clinicData.sessions || clinicData.Sessions || '',
          duration: clinicData.duration || clinicData.Duration || '',
          badgetext: clinicData.badgetext || clinicData.BadgeText || '',
          star: clinicData.star !== undefined && clinicData.star !== null ? clinicData.star : '5',
          bookingcount: clinicData.bookingcount !== undefined && clinicData.bookingcount !== null ? clinicData.bookingcount : '0',
          description: clinicData.description || clinicData.Description || '',
          technologydetail: clinicData.technologydetail || clinicData.TechnologyDetail || '',
          isfeatured: clinicData.isfeatured == 1 || clinicData.IsFeatured == 1 || clinicData.isfeatured === true,
          isactive: clinicData.isactive == 1 || clinicData.IsActive == 1 || clinicData.isactive === true,
        });

        const currentImage = clinicData.imagemain || clinicData.ImageMain || clinicData.image || clinicData.Image;
        if (currentImage) {
          setPreviewImage(currentImage.startsWith('/') ? `${API_URL}${currentImage}` : `${API_URL}/media/clinic/${currentImage}`);
        }
        setExistingSubImages(clinicData.sub_images || []);
      } catch (err) {
        setMessage(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setImage(file);
      setPreviewImage(URL.createObjectURL(file));
    }
  };

  const handleSubImagesChange = (event) => {
    const files = Array.from(event.target.files || []);
    if (files.length === 0) return;
    const newSubImages = [...subImages, ...files];
    const newPreviews = files.map((file) => URL.createObjectURL(file));
    setSubImages(newSubImages);
    setPreviewSubImages((prev) => [...prev, ...newPreviews]);
    event.target.value = "";
  };

  const handleRemoveNewSubImage = (index) => {
    URL.revokeObjectURL(previewSubImages[index]);
    setSubImages((prev) => prev.filter((_, i) => i !== index));
    setPreviewSubImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleRemoveExistingSubImage = (imageId) => {
    setDeletedSubImageIds((current) => [...current, imageId]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setMessage('');

    try {
      const data = new FormData();
      Object.entries(formData).forEach(([key, value]) => {
        if (key === 'isfeatured' || key === 'isactive') {
          data.append(key, value ? 1 : 0);
        } else if (value !== null && value !== undefined && value !== '') {
          data.append(key, value);
        }
      });

      if (image) {
        data.append('image', image);
      }

      subImages.forEach((file) => {
        data.append('sub_images', file);
      });
      data.append('deleted_sub_image_ids', JSON.stringify(deletedSubImageIds));

      const response = await fetch(`${API_URL}/api/clinic/${id}`, {
        method: 'PUT',
        body: data,
      });

      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message || 'Cập nhật dịch vụ thất bại');

      navigate('/admin/clinic');
    } catch (err) {
      setMessage(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) return <div className="p-3">Đang tải dữ liệu dịch vụ...</div>;

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Sửa thông tin dịch vụ khám</h1>
      </div>

      <div style={{ padding: '0px 15px' }}>
        {message && (
          <div className="alert alert-danger" role="alert">
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} encType="multipart/form-data">
          {/* Danh mục dịch vụ */}
          <div className="pb-3">
            <label htmlFor="category_id" className="form-label">
              Danh mục dịch vụ
            </label>
            <select
              id="category_id"
              name="category_id"
              className="form-select"
              value={formData.category_id}
              onChange={handleChange}
            >
              <option value="">-- Chọn danh mục dịch vụ --</option>
              {categories.map((cat) => (
                <option key={categoryId(cat)} value={categoryId(cat)}>
                  {categoryName(cat)}
                </option>
              ))}
            </select>
          </div>

          {/* Mã dịch vụ */}
          <div className="pb-3">
            <label htmlFor="servicecode" className="form-label">
              Mã dịch vụ
            </label>
            <input
              id="servicecode"
              name="servicecode"
              type="text"
              className="form-control"
              value={formData.servicecode}
              onChange={handleChange}
              autoComplete="off"
            />
          </div>

          {/* Tên dịch vụ */}
          <div className="pb-3">
            <label htmlFor="servicename" className="form-label">
              Tên dịch vụ <span className="text-danger">*</span>
            </label>
            <input
              id="servicename"
              name="servicename"
              type="text"
              className="form-control"
              value={formData.servicename}
              onChange={handleChange}
              autoComplete="off"
              required
            />
          </div>

          {/* Mô tả ngắn (Subtitle) */}
          <div className="pb-3">
            <label htmlFor="subtitle" className="form-label">
              Tên tiếng anh
            </label>
            <input
              id="subtitle"
              name="subtitle"
              type="text"
              className="form-control"
              value={formData.subtitle}
              onChange={handleChange}
              autoComplete="off"
            />
          </div>

          {/* Giá & Giá khuyến mãi */}
          <div className="row pb-3">
            <div className="col-md-6">
              <label htmlFor="price" className="form-label">
                Giá gốc (VNĐ)
              </label>
              <input
                id="price"
                name="price"
                type="number"
                className="form-control"
                value={formData.price}
                onChange={handleChange}
                autoComplete="off"
              />
            </div>
            <div className="col-md-6">
              <label htmlFor="pricesale" className="form-label">
                Giá khuyến mãi (VNĐ)
              </label>
              <input
                id="pricesale"
                name="pricesale"
                type="number"
                className="form-control"
                value={formData.pricesale}
                onChange={handleChange}
                autoComplete="off"
              />
            </div>
          </div>

          {/* Số buổi & Thời gian làm */}
          <div className="row pb-3">
            <div className="col-md-6">
              <label htmlFor="sessions" className="form-label">
                Số buổi (Ví dụ: 5 buổi, 10 buổi)
              </label>
              <input
                id="sessions"
                name="sessions"
                type="text"
                className="form-control"
                value={formData.sessions}
                onChange={handleChange}
                autoComplete="off"
              />
            </div>
            <div className="col-md-6">
              <label htmlFor="duration" className="form-label">
                Thời gian / buổi (Ví dụ: 60 phút)
              </label>
              <input
                id="duration"
                name="duration"
                type="text"
                className="form-control"
                value={formData.duration}
                onChange={handleChange}
                autoComplete="off"
              />
            </div>
          </div>

          {/* Huy hiệu, Đánh giá, Lượt đặt */}
          <div className="row pb-3">
            <div className="col-md-4">
              <label htmlFor="badgetext" className="form-label">
                Huy hiệu (Ví dụ: Mới, HOT, Bán chạy)
              </label>
              <input
                id="badgetext"
                name="badgetext"
                type="text"
                className="form-control"
                value={formData.badgetext}
                onChange={handleChange}
                autoComplete="off"
              />
            </div>
            <div className="col-md-4">
              <label htmlFor="star" className="form-label">
                Đánh giá (Số sao 1 - 5)
              </label>
              <input
                id="star"
                name="star"
                type="number"
                step="0.1"
                min="0"
                max="5"
                className="form-control"
                value={formData.star}
                onChange={handleChange}
                autoComplete="off"
              />
            </div>
            <div className="col-md-4">
              <label htmlFor="bookingcount" className="form-label">
                Lượt đặt / Lượt mua
              </label>
              <input
                id="bookingcount"
                name="bookingcount"
                type="number"
                className="form-control"
                value={formData.bookingcount}
                onChange={handleChange}
                autoComplete="off"
              />
            </div>
          </div>

          {/* Mô tả chi tiết */}
          <div className="pb-3">
            <label htmlFor="description" className="form-label">
              Mô tả chi tiết
            </label>
            <RichTextEditor
              id="description"
              value={formData.description}
              onChange={(value) =>
                setFormData((current) => ({ ...current, description: value }))
              }
              placeholder="Nhập mô tả chi tiết dịch vụ..."
            />
          </div>

          {/* Chi tiết công nghệ */}
          <div className="pb-3">
            <label htmlFor="technologydetail" className="form-label">
              Chi tiết công nghệ
            </label>
            <textarea
              id="technologydetail"
              name="technologydetail"
              className="form-control"
              rows="3"
              value={formData.technologydetail}
              onChange={handleChange}
            />
          </div>

          <div className="pb-3">
            <label htmlFor="image" className="form-label">
              Ảnh
            </label>
            <input
              id="image"
              name="image"
              type="file"
              className="form-control"
              accept="image/*"
              onChange={handleImageChange}
            />
            {previewImage && (
              <div className="mt-3">
                <img
                  src={previewImage}
                  alt="Clinic preview"
                  style={{
                    height: '200px',
                    width: '200px',
                    objectFit: 'contain',
                    borderRadius: '6px',
                  }}
                />
              </div>
            )}
          </div>

          <div className="pb-3">
            <label htmlFor="sub_images" className="form-label">Ảnh phụ dịch vụ</label>
            <input
              id="sub_images"
              type="file"
              multiple
              className="form-control"
              accept="image/*"
              onChange={handleSubImagesChange}
            />
            {(previewSubImages.length > 0 || (existingSubImages && existingSubImages.filter(img => !deletedSubImageIds.includes(img.image_id || img.Image_ID)).length > 0)) && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '10px' }}>
                {existingSubImages
                  .filter((img) => !deletedSubImageIds.includes(img.image_id ?? img.Image_ID))
                  .map((img) => {
                    const imgId = img.image_id ?? img.Image_ID;
                    const imgUrl = img.imageurl ?? img.ImageUrl ?? img.image ?? '';
                    const fullUrl = imgUrl.startsWith('/') ? `${API_URL}${imgUrl}` : `${API_URL}/media/clinic/${imgUrl}`;
                    return (
                      <div key={`existing-${imgId}`} style={{ position: 'relative', width: '80px', height: '80px' }}>
                        <img
                          src={fullUrl}
                          alt="Ảnh phụ"
                          style={{ width: '80px', height: '80px', objectFit: 'cover', borderRadius: '6px' }}
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveExistingSubImage(imgId)}
                          style={{
                            position: 'absolute',
                            top: '-6px',
                            right: '-6px',
                            background: '#dc3545',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '50%',
                            width: '22px',
                            height: '22px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            fontSize: '12px',
                            padding: 0,
                            lineHeight: 1
                          }}
                          aria-label="Xóa ảnh phụ"
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
                {previewSubImages.map((src, index) => (
                  <div key={`new-${index}`} style={{ position: 'relative', width: '80px', height: '80px' }}>
                    <img
                      src={src}
                      alt={`Ảnh phụ mới ${index + 1}`}
                      style={{ width: '80px', height: '80px', objectFit: 'cover', borderRadius: '6px' }}
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveNewSubImage(index)}
                      style={{
                        position: 'absolute',
                        top: '-6px',
                        right: '-6px',
                        background: '#dc3545',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '50%',
                        width: '22px',
                        height: '22px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        fontSize: '12px',
                        padding: 0,
                        lineHeight: 1
                      }}
                      aria-label="Xóa ảnh phụ"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pb-3">
            <input
              id="isFeaturedCheck"
              name="isfeatured"
              className="form-check-input me-2"
              type="checkbox"
              checked={formData.isfeatured}
              onChange={handleChange}
            />
            <label className="form-check-label" htmlFor="isFeaturedCheck">
              Nổi bật
            </label>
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
              {isSubmitting ? 'Đang cập nhật...' : 'Cập nhật dịch vụ'}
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