import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { authFetch as fetch } from "../apiFetch";
import AdminSearchBar from "../AdminSearchBar";
import { PageSizeSelector, PaginationFooter } from "../AdminPagination";
import { useAdminPagination, useAdminSearch } from "../useAdminPagination";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const getImageUrl = (image) => {
  if (/^https?:\/\//i.test(image)) return image;
  const baseUrl = API_URL.replace(/\/+$/, "");
  return image.startsWith("/")
    ? `${baseUrl}${image}`
    : `${baseUrl}/media/products/${image}`;
};

export default function AllProduct() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("danger");
  const { filteredItems, setSearchTerm } = useAdminSearch(products);
  const {
    currentPage,
    handlePageSizeChange,
    pageItems,
    pageSize,
    setCurrentPage,
    startIndex,
  } = useAdminPagination(filteredItems);

  useEffect(() => {
    let mounted = true;
    fetch(`${API_URL}/api/product`)
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (!response.ok)
          throw new Error(data?.message || "Không thể tải danh sách sản phẩm");
        return data;
      })
      .then((data) => {
        if (mounted) setProducts(Array.isArray(data) ? data : []);
      })
      .catch((error) => {
        if (mounted) setMessage(error.message);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleDelete = async (productId) => {
    if (!window.confirm("Bạn có chắc chắn muốn xóa sản phẩm này không?"))
      return;
    try {
      const response = await fetch(`${API_URL}/api/product/${productId}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.message || "Không thể xóa sản phẩm");
      setProducts((current) =>
        current.filter(
          (product) =>
            String(product.product_id ?? product.Product_ID) !==
            String(productId),
        ),
      );
      setMessageType("success");
      setMessage(data?.message || "Đã xóa sản phẩm");
    } catch (error) {
      setMessageType("danger");
      setMessage(error.message);
    }
  };

  return (
    <div className="p-3">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Quản lý sản phẩm</h1>
        <div className="admin-page-actions">
          <PageSizeSelector
            pageSize={pageSize}
            onChange={handlePageSizeChange}
          />
          <Link to="/admin/create-product" className="btn btn-primary">
            Thêm sản phẩm
          </Link>
        </div>
      </div>
      <AdminSearchBar
        onSearch={(searchTerm) => {
          setSearchTerm(searchTerm);
          setCurrentPage(1);
        }}
        placeholder="Tìm tên, danh mục, thương hiệu hoặc nhà cung cấp..."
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
              <th>Ảnh</th>
              <th>Sản phẩm</th>
              <th>Danh mục</th>
              <th>Thương hiệu</th>
              <th>Nhà cung cấp</th>
              <th>Giá</th>
              <th>Số lượng</th>
              <th>Đánh giá</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody className="table-border-bottom-0">
            {loading ? (
              <tr>
                <td colSpan="11">Đang tải dữ liệu...</td>
              </tr>
            ) : products.length === 0 ? (
              <tr>
                <td colSpan="11">Chưa có sản phẩm.</td>
              </tr>
            ) : (
              pageItems.map((product, index) => {
                const productId = product.product_id ?? product.Product_ID;
                const name =
                  product.name ??
                  product.Name ??
                  product.productname ??
                  product.ProductName;
                const englishName =
                  product.englishname ??
                  product.EnglishName ??
                  product.english_name;
                const image =
                  product.imagemain ??
                  product.ImageMain ??
                  product.image ??
                  product.Image;
                const active = product.isactive ?? product.IsActive;
                return (
                  <tr key={productId}>
                    <td>{startIndex + index + 1}</td>
                    <td>
                      {image ? (
                        <img
                          src={getImageUrl(image)}
                          alt={name}
                          style={{
                            width: 64,
                            height: 64,
                            objectFit: "cover",
                            borderRadius: 4,
                          }}
                        />
                      ) : (
                        <span className="text-muted">Chưa có ảnh</span>
                      )}
                    </td>
                    <td className="text-start">
                      <strong>{name}</strong>
                      {englishName && (
                        <>
                          <br />
                          <small className="text-muted">{englishName}</small>
                        </>
                      )}
                    </td>
                    <td>
                      {product.categorynames ??
                        product.CategoryNames ??
                        product.categoryname ??
                        product.CategoryName ??
                        "—"}
                    </td>
                    <td>{product.brandname ?? product.BrandName ?? "—"}</td>
                    <td>
                      {product.providername ?? product.ProviderName ?? "—"}
                    </td>
                    <td>
                      {Number(
                        product.pricesale ??
                          product.PriceSale ??
                          product.price ??
                          product.Price ??
                          0,
                      ).toLocaleString("vi-VN")}{" "}
                      đ
                    </td>
                    <td>{product.quantity ?? product.Quantity ?? 0}</td>
                    <td>
                      {Number(product.star ?? product.Star ?? 0).toFixed(2)} / 5
                    </td>
                    <td>
                      {active == 1 || active === true ? (
                        <span className="badge bg-label-primary">Đang bán</span>
                      ) : (
                        <span className="badge bg-label-danger">Ngừng bán</span>
                      )}
                    </td>
                    <td>
                      <div className="d-flex justify-content-center gap-2">
                        <Link
                          to={`/admin/edit-product/${productId}`}
                          className="btn btn-sm btn-outline-primary"
                        >
                          Sửa
                        </Link>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => handleDelete(productId)}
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
        itemLabel="sản phẩm"
      />
    </div>
  );
}
