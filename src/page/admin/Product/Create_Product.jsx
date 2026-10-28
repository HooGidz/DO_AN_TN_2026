import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import RichTextEditor from "../../../component/RichTextEditor";
import { appendProductRichTextImages } from "../../../utils/productDetailImages";

import { authFetch as fetch } from "../apiFetch";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const categoryId = (item) => item.category_id ?? item.Category_ID;
const providerId = (item) => item.provider_id ?? item.Provider_ID;
const brandId = (item) => item.brand_id ?? item.Brand_ID;

export default function CreateProduct() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    name: "",
    englishname: "",
    brand_id: "",
    sku: "",
    barcode: "",
    size: "",
    skintype: "",
    ingredients: "",
    origin: "",
    expirydate: "",
    productfunction: "",
    usageguide: "",
    description: "",
    detail: "",
    price: "",
    pricesale: "",
    quantity: "0",
    unit: "",
    category_ids: [],
    provider_id: "",
    star: "0",
    isnew: false,
    isbestseller: false,
    isactive: true,
  });
  const [categories, setCategories] = useState([]);
  const [categoryToAdd, setCategoryToAdd] = useState("");
  const [providers, setProviders] = useState([]);
  const [brands, setBrands] = useState([]);
  const [image, setImage] = useState(null);
  const [previewImage, setPreviewImage] = useState("");
  const [subImages, setSubImages] = useState([]);
  const [previewSubImages, setPreviewSubImages] = useState([]);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showFloatingBtn, setShowFloatingBtn] = useState(true);

  useEffect(() => {
    const handleScroll = () => {
      const scrollHeight = document.documentElement.scrollHeight;
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const clientHeight = window.innerHeight;
      if (scrollTop + clientHeight >= scrollHeight - 120) {
        setShowFloatingBtn(false);
      } else {
        setShowFloatingBtn(true);
      }
    };
    window.addEventListener('scroll', handleScroll);
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    Promise.all([
      fetch(`${API_URL}/api/product-category`),
      fetch(`${API_URL}/api/provider`),
      fetch(`${API_URL}/api/brand`),
    ])
      .then(async ([categoryResponse, providerResponse, brandResponse]) => {
        const [categoryData, providerData, brandData] = await Promise.all([
          categoryResponse.json(),
          providerResponse.json(),
          brandResponse.json(),
        ]);
        if (!categoryResponse.ok)
          throw new Error(categoryData?.message || "Không thể tải danh mục");
        if (!providerResponse.ok)
          throw new Error(
            providerData?.message || "Không thể tải nhà cung cấp",
          );
        if (!brandResponse.ok)
          throw new Error(brandData?.message || "Không thể tải thương hiệu");
        setCategories(Array.isArray(categoryData) ? categoryData : []);
        setProviders(Array.isArray(providerData) ? providerData : []);
        setBrands(Array.isArray(brandData) ? brandData : []);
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

  const handleCategoryChange = (event) => {
    const selectedId = event.target.value;
    if (!selectedId) return;
    setFormData((current) =>
      current.category_ids.includes(selectedId)
        ? current
        : { ...current, category_ids: [...current.category_ids, selectedId] },
    );
    setCategoryToAdd("");
  };

  const handleRemoveCategory = (selectedId) => {
    setFormData((current) => ({
      ...current,
      category_ids: current.category_ids.filter((id) => id !== selectedId),
    }));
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

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage("");
    try {
      const data = new FormData();
      const productData = {
        ...formData,
        isnew: formData.isnew ? "1" : "0",
        isbestseller: formData.isbestseller ? "1" : "0",
        isactive: formData.isactive ? "1" : "0",
      };
      Object.entries(productData).forEach(([key, value]) => {
        if (key !== "category_ids") data.append(key, value);
      });
      const richTextFields = await appendProductRichTextImages(data, [
        { name: "detail", value: formData.detail },
        { name: "ingredients", value: formData.ingredients },
        { name: "usageguide", value: formData.usageguide },
      ]);
      data.set("detail", richTextFields.detail);
      data.set("ingredients", richTextFields.ingredients);
      data.set("usageguide", richTextFields.usageguide);
      data.append("category_ids", JSON.stringify(formData.category_ids));
      if (image) data.append("image", image);
      subImages.forEach((file) => {
        data.append("sub_images", file);
      });
      const response = await fetch(`${API_URL}/api/product`, {
        method: "POST",
        body: data,
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.message || "Không thể thêm sản phẩm");
      navigate("/admin/product");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-3">
      <h1 className="pb-2">Thêm sản phẩm</h1>
      <div style={{ padding: "0 15px" }}>
        {message && (
          <div className="alert alert-danger" role="alert">
            {message}
          </div>
        )}
        <form onSubmit={handleSubmit} encType="multipart/form-data">
          {showFloatingBtn && (
            <div style={{ position: 'fixed', top: '85px', right: '30px', zIndex: 1050 }}>
              <button
                type="submit"
                className="btn btn-primary shadow-lg px-3 py-2"
                disabled={isSubmitting || formData.category_ids.length === 0}
              >
                {isSubmitting ? 'Đang thêm...' : 'Thêm sản phẩm'}
              </button>
            </div>
          )}
          <div className="pb-3">
            <label htmlFor="name" className="form-label">
              Tên sản phẩm
            </label>
            <input
              id="name"
              name="name"
              className="form-control"
              value={formData.name}
              onChange={handleChange}
              required
            />
          </div>
          <div className="pb-3">
            <label htmlFor="englishname" className="form-label">
              Tên sản phẩm (tiếng Anh)
            </label>
            <input
              id="englishname"
              name="englishname"
              className="form-control"
              value={formData.englishname}
              onChange={handleChange}
            />
          </div>
          <div className="row">
            <div className="col-md-6 pb-3">
              <label htmlFor="brand_id" className="form-label">
                Thương hiệu
              </label>
              <select
                id="brand_id"
                name="brand_id"
                className="form-select"
                value={formData.brand_id}
                onChange={handleChange}
              >
                <option value="">-- Không chọn --</option>
                {brands.map((item) => (
                  <option key={brandId(item)} value={brandId(item)}>
                    {item.brandname ?? item.BrandName}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-md-3 pb-3">
              <label htmlFor="sku" className="form-label">
                SKU
              </label>
              <input
                id="sku"
                name="sku"
                className="form-control"
                value={formData.sku}
                onChange={handleChange}
              />
            </div>
            <div className="col-md-3 pb-3">
              <label htmlFor="barcode" className="form-label">
                Mã vạch
              </label>
              <input
                id="barcode"
                name="barcode"
                className="form-control"
                value={formData.barcode}
                onChange={handleChange}
              />
            </div>
          </div>
          <div className="row">
            <div className="col-md-3 pb-3">
              <label htmlFor="size" className="form-label">
                Dung tích / kích cỡ
              </label>
              <input
                id="size"
                name="size"
                className="form-control"
                value={formData.size}
                onChange={handleChange}
              />
            </div>
            <div className="col-md-3 pb-3">
              <label htmlFor="unit" className="form-label">
                Đơn vị
              </label>
              <input
                id="unit"
                name="unit"
                className="form-control"
                value={formData.unit}
                onChange={handleChange}
              />
            </div>
            <div className="col-md-3 pb-3">
              <label htmlFor="price" className="form-label">
                Giá bán (VNĐ)
              </label>
              <input
                id="price"
                name="price"
                type="number"
                min="0"
                step="1"
                className="form-control"
                value={formData.price}
                onChange={handleChange}
                required
              />
            </div>
            <div className="col-md-3 pb-3">
              <label htmlFor="pricesale" className="form-label">
                Giá khuyến mãi
              </label>
              <input
                id="pricesale"
                name="pricesale"
                type="number"
                min="0"
                step="1"
                className="form-control"
                value={formData.pricesale}
                onChange={handleChange}
              />
            </div>
            <div className="col-md-3 pb-3">
              <label htmlFor="quantity" className="form-label">
                Số lượng tồn kho
              </label>
              <input
                id="quantity"
                name="quantity"
                type="number"
                min="0"
                step="1"
                className="form-control"
                value={formData.quantity}
                onChange={handleChange}
                required
              />
            </div>
            <div className="col-md-3 pb-3">
              <label htmlFor="star" className="form-label">
                Điểm đánh giá (0–5)
              </label>
              <input
                id="star"
                name="star"
                type="number"
                min="0"
                max="5"
                step="0.01"
                className="form-control"
                value={formData.star}
                onChange={handleChange}
                required
              />
            </div>
          </div>
          <div className="row">
            <div className="col-md-6 pb-3">
              <label htmlFor="category_ids" className="form-label">
                Danh mục sản phẩm
              </label>
              <select
                id="category_ids"
                name="category_ids"
                className="form-select"
                value={categoryToAdd}
                onChange={handleCategoryChange}
              >
                <option value="">-- Chọn danh mục để thêm --</option>
                {categories
                  .filter(
                    (item) =>
                      !formData.category_ids.includes(String(categoryId(item))),
                  )
                  .map((item) => (
                    <option key={categoryId(item)} value={categoryId(item)}>
                      {item.categoryname ?? item.CategoryName}
                    </option>
                  ))}
              </select>
              {formData.category_ids.length === 0 ? (
                <div className="form-text text-danger">
                  Vui lòng thêm ít nhất một danh mục.
                </div>
              ) : (
                <ul className="list-group mt-2">
                  {formData.category_ids.map((selectedId) => {
                    const category = categories.find(
                      (item) => String(categoryId(item)) === selectedId,
                    );
                    return (
                      <li
                        key={selectedId}
                        className="list-group-item d-flex justify-content-between align-items-center"
                      >
                        <span>
                          {category?.categoryname ??
                            category?.CategoryName ??
                            selectedId}
                        </span>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => handleRemoveCategory(selectedId)}
                          aria-label={`Bỏ danh mục ${category?.categoryname ?? category?.CategoryName ?? selectedId}`}
                        >
                          Bỏ chọn
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div className="col-md-6 pb-3">
              <label htmlFor="provider_id" className="form-label">
                Nhà cung cấp
              </label>
              <select
                id="provider_id"
                name="provider_id"
                className="form-select"
                value={formData.provider_id}
                onChange={handleChange}
                required
              >
                <option value="">-- Chọn nhà cung cấp --</option>
                {providers.map((item) => (
                  <option key={providerId(item)} value={providerId(item)}>
                    {item.providername ?? item.ProviderName}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="row">
            <div className="col-md-6 pb-3">
              <label htmlFor="skintype" className="form-label">
                Loại da
              </label>
              <input
                id="skintype"
                name="skintype"
                className="form-control"
                value={formData.skintype}
                onChange={handleChange}
              />
            </div>
            <div className="col-md-6 pb-3">
              <label htmlFor="origin" className="form-label">
                Xuất xứ
              </label>
              <input
                id="origin"
                name="origin"
                className="form-control"
                value={formData.origin}
                onChange={handleChange}
              />
            </div>
            <div className="col-md-6 pb-3">
              <label htmlFor="expirydate" className="form-label">
                Hạn sử dụng
              </label>
              <input
                id="expirydate"
                name="expirydate"
                className="form-control"
                value={formData.expirydate}
                onChange={handleChange}
              />
            </div>
            <div className="col-md-6 pb-3">
              <label htmlFor="ingredients" className="form-label">
                Thành phần
              </label>
              <RichTextEditor
                id="ingredients"
                value={formData.ingredients}
                onChange={(value) =>
                  setFormData((current) => ({ ...current, ingredients: value }))
                }
                placeholder="Nhập thành phần sản phẩm..."
              />
            </div>
          </div>
          <div className="pb-3">
            <label htmlFor="image" className="form-label">
              Ảnh sản phẩm
            </label>
            <input
              id="image"
              type="file"
              className="form-control"
              accept="image/*"
              required
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  setImage(file);
                  setPreviewImage(URL.createObjectURL(file));
                }
              }}
            />
            {previewImage && (
              <img
                src={previewImage}
                alt="Xem trước sản phẩm"
                className="mt-3"
                style={{
                  width: 180,
                  height: 180,
                  objectFit: "cover",
                  borderRadius: 4,
                }}
              />
            )}
          </div>
          <div className="pb-3">
            <label htmlFor="sub_images" className="form-label">
              Ảnh phụ sản phẩm
            </label>
            <input
              id="sub_images"
              type="file"
              multiple
              className="form-control"
              accept="image/*"
              onChange={handleSubImagesChange}
            />
            {previewSubImages.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '10px' }}>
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
            <label htmlFor="description" className="form-label">
              Mô tả
            </label>
            <textarea
              id="description"
              name="description"
              className="form-control"
              rows="3"
              value={formData.description}
              onChange={handleChange}
            />
          </div>
          <div className="pb-3">
            <label htmlFor="detail" className="form-label">
              Chi tiết sản phẩm
            </label>
            <RichTextEditor
              id="detail"
              value={formData.detail}
              onChange={(value) =>
                setFormData((current) => ({ ...current, detail: value }))
              }
              placeholder="Nhập chi tiết sản phẩm..."
            />
          </div>
          <div className="pb-3">
            <label htmlFor="productfunction" className="form-label">
              Công dụng
            </label>
            <textarea
              id="productfunction"
              name="productfunction"
              className="form-control"
              rows="2"
              value={formData.productfunction}
              onChange={handleChange}
            />
          </div>
          <div className="pb-3">
            <label htmlFor="usageguide" className="form-label">
              Hướng dẫn sử dụng
            </label>
            <RichTextEditor
              id="usageguide"
              value={formData.usageguide}
              onChange={(value) =>
                setFormData((current) => ({ ...current, usageguide: value }))
              }
              placeholder="Nhập hướng dẫn sử dụng..."
            />
          </div>
          <div className="d-flex flex-wrap gap-4 pb-3">
            <label>
              <input
                name="isnew"
                className="form-check-input me-2"
                type="checkbox"
                checked={formData.isnew}
                onChange={handleChange}
              />
              Sản phẩm mới
            </label>
            <label>
              <input
                name="isbestseller"
                className="form-check-input me-2"
                type="checkbox"
                checked={formData.isbestseller}
                onChange={handleChange}
              />
              Bán chạy
            </label>
            <label>
              <input
                name="isactive"
                className="form-check-input me-2"
                type="checkbox"
                checked={formData.isactive}
                onChange={handleChange}
              />
              Đang kinh doanh
            </label>
          </div>
          <div className="d-flex gap-2 mt-3">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting || formData.category_ids.length === 0}
            >
              {isSubmitting ? "Đang thêm..." : "Thêm sản phẩm"}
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
