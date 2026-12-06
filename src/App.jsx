import React from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { CartProvider } from "./context/CartContext";
import AddToCartModal from "./component/AddToCartModal";
import AdminLayout from "./page/admin/AdminLayout";
import AdminDashboard from "./page/admin/AdminDashboard";
import AllUser from "./page/admin/User/All_User";
import CreateUser from "./page/admin/User/Create_User";
import EditUser from "./page/admin/User/Edit_User";
import AllRole from "./page/admin/Role/All_Role";
import CreateRole from "./page/admin/Role/Create_Role";
import EditRole from "./page/admin/Role/Edit_Role";
import AllContact from "./page/admin/Contact/All_Contact";
import EditContact from "./page/admin/Contact/Edit_Contact";
import Menu from "./page/admin/Menu/All_Menu";
import CreateMenu from "./page/admin/Menu/Create_Menu";
import EditMenu from "./page/admin/Menu/Edit_Menu";
import AllBanner from "./page/admin/Banner/All_Banner";
import CreateBanner from "./page/admin/Banner/Create_Banner";
import EditBanner from "./page/admin/Banner/Edit_Banner";
import AllProductCategory from "./page/admin/ProductCategory/All_ProductCategory";
import CreateProductCategory from "./page/admin/ProductCategory/Create_ProductCategory";
import EditProductCategory from "./page/admin/ProductCategory/Edit_ProductCategory";
import AllClinic from "./page/admin/ClinicCategory/All_Category";
import CreateClinic from "./page/admin/ClinicCategory/Create_Category";
import EditClinic from "./page/admin/ClinicCategory/Edit_Category";
import AllClinicService from "./page/admin/Clinic/All_Clinic";
import CreateClinicService from "./page/admin/Clinic/Create_Clinic";
import EditClinicService from "./page/admin/Clinic/Edit_Clinic";
import AppointmentManagement from "./page/admin/Appointment/AppointmentManagement";
import CreateAppointment from "./page/admin/Appointment/Create_Appointment";
import EditAppointment from "./page/admin/Appointment/Edit_Appointment";

import AllProduct from "./page/admin/Product/All_Product";
import CreateProduct from "./page/admin/Product/Create_Product";
import EditProduct from "./page/admin/Product/Edit_Product";
import AllBrand from "./page/admin/Brand/All_Brand";
import CreateBrand from "./page/admin/Brand/Create_Brand";
import EditBrand from "./page/admin/Brand/Edit_Brand";
import AllProvider from "./page/admin/Provider/All_Provider";
import CreateProvider from "./page/admin/Provider/Create_Provider";
import EditProvider from "./page/admin/Provider/Edit_Provider";
import AllBlog from "./page/admin/Blog/All_Blog";
import CreateBlog from "./page/admin/Blog/Create_Blog";
import EditBlog from "./page/admin/Blog/Edit_Blog";
import AllBlogComment from "./page/admin/BlogComment/All_BlogComment";
import CreateBlogComment from "./page/admin/BlogComment/Create_BlogComment";
import EditBlogComment from "./page/admin/BlogComment/Edit_BlogComment";
import AllProductReview from "./page/admin/ProductReview/All_ProductReview";
import CreateProductReview from "./page/admin/ProductReview/Create_ProductReview";
import EditProductReview from "./page/admin/ProductReview/Edit_ProductReview";
import AllProductQA from "./page/admin/ProductQA/All_ProductQA";
import CreateProductQA from "./page/admin/ProductQA/Create_ProductQA";
import EditProductQA from "./page/admin/ProductQA/Edit_ProductQA";

import AllInventory from "./page/admin/Inventory/All_Inventory";
import CreateInventory from "./page/admin/Inventory/Create_Inventory";
import InventoryDetail from "./page/admin/Inventory/Edit_Inventory";
import OrderManagement from "./page/admin/Order/OrderManagement";
import RequireAdmin from "./page/admin/RequireAdmin";
import Login from "./page/admin/Login";
import UserLayout from "./page/users/UserLayout";
import Home from "./page/users/Home.jsx";
import Product from "./page/users/Product.jsx";
import ProductDetail from "./page/users/ProductDetail.jsx";
import Service from "./page/users/Service.jsx";
import BrandDetail from "./page/users/BrandDetail.jsx";
import BrandListPage from "./page/users/BrandListPage.jsx";
import BlogPage from "./page/users/BlogPage.jsx";
import BlogDetailPage from "./page/users/BlogDetailPage.jsx";

import PriceService from "./page/users/PriceService.jsx";
import ServiceDetail from "./page/users/ServiceDetail.jsx";
import Cart from "./page/users/Cart.jsx";
import Checkout from "./page/users/Checkout.jsx";
import MyOrders from "./page/users/MyOrders.jsx";
import MyAppointments from "./page/users/MyAppointments.jsx";
import Contact from "./page/users/Contact.jsx";
import OrderDetail from "./page/users/OrderDetail.jsx";
import MyAccount from "./page/users/MyAccount.jsx";
import MyAddress from "./page/users/MyAddress.jsx";
import ProfileInfoPage from "./page/users/ProfileInfo.jsx";
import MyQA from "./page/users/MyQA.jsx";

import Wishlist from "./page/users/Wishlist.jsx";

import AiFaceAnalysis from "./page/users/AiFaceAnalysis.jsx";
import AiFaceAgentTest from "./page/users/AiFaceAgentTest.jsx";

function App() {
  return (
    <BrowserRouter>
      <CartProvider>
        <ScrollToTop />
        <Routes>
          <Route element={<UserLayout />}>
            <Route index element={<Home />} />
            <Route path="user" element={<Home />} />
            <Route path="user/brands" element={<BrandListPage />} />
            <Route path="user/thuong-hieu" element={<BrandListPage />} />
            <Route path="user/brands/:brandAlias" element={<BrandDetail />} />
            <Route path="brand/:brandAlias" element={<BrandDetail />} />
            <Route path="brands/:brandAlias" element={<BrandDetail />} />
            <Route path="user/blog" element={<BlogPage />} />
            <Route path="user/blog/:slug" element={<BlogDetailPage />} />

            <Route path="user/home" element={<Home />} />
            <Route path="products" element={<Product />} />
            <Route
              path="products/best-sellers"
              element={<Product key="best-sellers" />}
            />
            <Route path="user/categories/:alias" element={<Product />} />
            <Route path="products/:alias" element={<ProductDetail />} />
            <Route path="user/clinic-services" element={<Service />} />
            <Route path="user/clinic-spa" element={<Service />} />
            <Route
              path="user/clinic-services/bang-gia"
              element={<PriceService />}
            />
            <Route
              path="user/clinic-services/:alias"
              element={<ServiceDetail />}
            />
            <Route path="checkout/cart" element={<Cart />} />
            <Route path="cart" element={<Cart />} />
            <Route path="checkout" element={<Checkout />} />
            <Route path="user/checkout" element={<Checkout />} />
            <Route path="user/checkout/cart" element={<Cart />} />
            <Route path="user/orders" element={<MyOrders />} />
            <Route path="user/appointments" element={<MyAppointments />} />
            <Route path="user/lien-he" element={<Contact />} />
            <Route path="user/orders/:order_id" element={<OrderDetail />} />
            <Route path="user/account" element={<MyAccount />} />
            <Route path="user/thong-tin" element={<ProfileInfoPage />} />
            <Route path="user/wishlists" element={<Wishlist />} />
            <Route path="user/face-analysis" element={<AiFaceAnalysis />} />
            <Route path="user/ai-phan-tich-da" element={<AiFaceAnalysis />} />
            <Route path="user/agent-test" element={<AiFaceAgentTest />} />

            <Route path="user/address" element={<MyAddress />} />
            <Route path="user/hoi-dap" element={<MyQA />} />
          </Route>

          {/* Các route khác của người dùng có thể được thêm vào đây */}

          {/* 1. Trang Đăng nhập tách biệt hoàn toàn */}
          <Route path="/admin/login" element={<Login />} />

          {/* 2. Cụm trang Admin dùng chung khung AdminLayout */}
          <Route
            path="/admin"
            element={
              <RequireAdmin>
                <AdminLayout />
              </RequireAdmin>
            }
          >
            <Route index element={<AdminDashboard />} />
            <Route path="menu" element={<Menu />} />
            <Route path="create-menu" element={<CreateMenu />} />
            <Route path="edit-menu/:id" element={<EditMenu />} />
            <Route path="banner" element={<AllBanner />} />
            <Route path="create-banner" element={<CreateBanner />} />
            <Route path="edit-banner/:id" element={<EditBanner />} />
            <Route path="blog" element={<AllBlog />} />
            <Route path="create-blog" element={<CreateBlog />} />
            <Route path="edit-blog/:id" element={<EditBlog />} />
            <Route path="blog-comment" element={<AllBlogComment />} />
            <Route path="create-blog-comment" element={<CreateBlogComment />} />
            <Route path="edit-blog-comment/:id" element={<EditBlogComment />} />
            <Route path="product-review" element={<AllProductReview />} />
            <Route
              path="create-product-review"
              element={<CreateProductReview />}
            />
            <Route
              path="edit-product-review/:id"
              element={<EditProductReview />}
            />
            <Route path="product-qa" element={<AllProductQA />} />
            <Route path="create-product-qa" element={<CreateProductQA />} />
            <Route path="edit-product-qa/:id" element={<EditProductQA />} />
            <Route path="inventory" element={<AllInventory />} />
            <Route path="inventory/new" element={<CreateInventory />} />
            <Route path="inventory/:id" element={<InventoryDetail />} />
            <Route path="inventory/:id/edit" element={<InventoryDetail />} />
            <Route path="order" element={<OrderManagement />} />
            <Route path="product-category" element={<AllProductCategory />} />
            <Route
              path="create-product-category"
              element={<CreateProductCategory />}
            />
            <Route
              path="edit-product-category/:id"
              element={<EditProductCategory />}
            />
            <Route path="clinic-category" element={<AllClinic />} />
            <Route path="create-clinic-category" element={<CreateClinic />} />
            <Route path="edit-clinic-category/:id" element={<EditClinic />} />
            <Route path="clinic" element={<AllClinicService />} />
            <Route path="create-clinic" element={<CreateClinicService />} />
            <Route path="edit-clinic/:id" element={<EditClinicService />} />
            <Route path="clinic-service" element={<AllClinicService />} />
            <Route
              path="create-clinic-service"
              element={<CreateClinicService />}
            />
            <Route
              path="edit-clinic-service/:id"
              element={<EditClinicService />}
            />
            <Route path="edit-appointment/:id" element={<EditAppointment />} />

            <Route path="create-appointment" element={<CreateAppointment />} />

            <Route path="appointments" element={<AppointmentManagement />} />

            <Route path="product" element={<AllProduct />} />
            <Route path="create-product" element={<CreateProduct />} />
            <Route path="edit-product/:id" element={<EditProduct />} />
            <Route path="brand" element={<AllBrand />} />
            <Route path="create-brand" element={<CreateBrand />} />
            <Route path="edit-brand/:id" element={<EditBrand />} />
            <Route path="provider" element={<AllProvider />} />
            <Route path="create-provider" element={<CreateProvider />} />
            <Route path="edit-provider/:id" element={<EditProvider />} />
            <Route path="users" element={<AllUser />} />
            <Route path="users/create" element={<CreateUser />} />
            <Route path="users/:id/edit" element={<EditUser />} />
            <Route path="role" element={<AllRole />} />
            <Route path="create-role" element={<CreateRole />} />
            <Route path="edit-role/:id" element={<EditRole />} />
            <Route path="contact" element={<AllContact />} />
            <Route path="edit-contact/:id" element={<EditContact />} />
          </Route>

          {/* Tự động chuyển hướng về /admin/login nếu truy cập trang không tồn tại */}
          {/* <Route path="*" element={<Navigate to="/admin/login" replace />} /> */}
        </Routes>
        <AddToCartModal />
      </CartProvider>
    </BrowserRouter>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();

  React.useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [pathname]);

  return null;
}

export default App;
