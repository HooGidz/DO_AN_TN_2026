import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";
import AdminSearchBar from "../AdminSearchBar";
import { PageSizeSelector, PaginationFooter } from "../AdminPagination";
import { useAdminPagination, useAdminSearch } from "../useAdminPagination";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const getImageUrl = (image) => {
  if (!image) return "";
  if (/^https?:\/\//i.test(image)) return image;
  return image.startsWith("/")
    ? `${API_URL}${image}`
    : `${API_URL}/media/brands/${image}`;
};

export default function AllBrand() {
  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("danger");
  const { filteredItems, setSearchTerm } = useAdminSearch(brands);
  const {
    currentPage,
    handlePageSizeChange,
    pageItems,
    pageSize,
    setCurrentPage,
    startIndex,
  } = useAdminPagination(filteredItems);

  useEffect(() => {
    fetch(`${API_URL}/api/brand`)
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(
            data?.message || "Không thể tải danh sách thương hiệu",
          );
        setBrands(Array.isArray(data) ? data : []);
      })
      .catch((error) => setMessage(error.message))
      .finally(() => setLoading(false));
  }, []);

  const handleDelete = async (brandId) => {
    if (!window.confirm("Bạn có chắc chắn muốn xóa thương hiệu này không?"))
      return;
    try {
      const response = await fetch(`${API_URL}/api/brand/${brandId}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.message || "Không thể xóa thương hiệu");
      setBrands((current) =>
        current.filter(
          (brand) =>
            String(brand.brand_id ?? brand.Brand_ID) !== String(brandId),
        ),
      );
      setMessageType("success");
      setMessage(data?.message || "Xóa thương hiệu thành công");
    } catch (error) {
      setMessageType("danger");
      setMessage(error.message);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Quản lý thương hiệu</h1>
        <div className="admin-page-actions">
          <PageSizeSelector
            pageSize={pageSize}
            onChange={handlePageSizeChange}
          />
          <Link to="/admin/create-brand" className="btn btn-primary">
            Thêm thương hiệu
          </Link>
        </div>
      </div>
      <AdminSearchBar
        onSearch={(searchTerm) => {
          setSearchTerm(searchTerm);
          setCurrentPage(1);
        }}
        placeholder="Tìm tên thương hiệu hoặc trạng thái..."
      />
      {message && (
        <div className={`alert alert-${messageType}`} role="alert">
          {message}
        </div>
      )}
      <div className="card table-responsive">
        <table className="table text-center align-middle">
          <thead>
            <tr>
              <th>STT</th>
              <th>Logo</th>
              <th>Hình ảnh sản phẩm</th>
              <th>Banner</th>
              <th>Tên thương hiệu</th>
              {/* <th>Alias</th> */}
              <th>Trạng thái</th>
              <th>Nổi bật</th>
              {/* <th>Ngày tạo</th> */}
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="8">Đang tải dữ liệu...</td>
              </tr>
            ) : brands.length === 0 ? (
              <tr>
                <td colSpan="8">Chưa có thương hiệu.</td>
              </tr>
            ) : (
              pageItems.map((brand, index) => {
                const brandId = brand.brand_id ?? brand.Brand_ID;
                const brandName = brand.brandname ?? brand.BrandName;
                const logo = brand.logo ?? brand.Logo;
                const brandProductImage =
                  brand.brandprodcutimage ?? brand.BrandProdcutImage;
                const banner = brand.banner ?? brand.Banner;
                const isActive = brand.isactive ?? brand.IsActive;
                const isFeatured = brand.isfeatured ?? brand.IsFeatured;
                // const createdAt = brand.createdat ?? brand.CreatedAt;
                return (
                  <tr key={brandId}>
                    <td>{startIndex + index + 1}</td>
                    <td>
                      {logo ? (
                        <img
                          src={getImageUrl(logo)}
                          alt={`Logo ${brandName}`}
                          style={{
                            width: 56,
                            height: 56,
                            objectFit: "contain",
                          }}
                        />
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td>
                      {brandProductImage ? (
                        <img
                          src={getImageUrl(brandProductImage)}
                          alt={`Hình ảnh sản phẩm ${brandName}`}
                          style={{
                            width: 96,
                            height: 56,
                            objectFit: "cover",
                            borderRadius: 6,
                          }}
                        />
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td>
                      {banner ? (
                        <img
                          src={getImageUrl(banner)}
                          alt={`Banner ${brandName}`}
                          style={{
                            width: 96,
                            height: 56,
                            objectFit: "cover",
                            borderRadius: 6,
                          }}
                        />
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className="text-start">
                      <strong>{brandName}</strong>
                      {brand.description && (
                        <div className="small text-muted">
                          {brand.description}
                        </div>
                      )}
                    </td>
                    {/* <td>{brand.alias ?? brand.Alias ?? "—"}</td> */}
                    <td>
                      {isActive ? (
                        <span className="badge bg-label-primary">
                          Hoạt động
                        </span>
                      ) : (
                        <span className="badge bg-label-danger">
                          Ngừng hoạt động
                        </span>
                      )}
                    </td>
                    <td>
                      {isFeatured ? (
                        <span className="badge bg-label-warning">Nổi bật</span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    {/* <td>
                      {createdAt
                        ? new Date(createdAt).toLocaleDateString("vi-VN")
                        : "—"}
                    </td> */}
                    <td>
                      <div className="d-flex justify-content-center gap-2">
                        <Link
                          to={`/admin/edit-brand/${brandId}`}
                          className="btn btn-sm btn-outline-primary"
                        >
                          Sửa
                        </Link>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => handleDelete(brandId)}
                        >
                          Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <PaginationFooter
        currentPage={currentPage}
        onPageChange={setCurrentPage}
        pageSize={pageSize}
        total={filteredItems.length}
        itemLabel="thương hiệu"
      />
    </div>
  );
}
