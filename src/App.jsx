import { BrowserRouter, Routes, Route } from 'react-router-dom';
import AdminLayout from './page/admin/AdminLayout';
import AdminDashboard from './page/admin/AdminDashboard';
import UserManager from './page/admin/UserManager';
import Menu from './page/admin/Menu/All_Menu';
import CreateMenu from './page/admin/Menu/Create_Menu';
import EditMenu from './page/admin/Menu/Edit_Menu';
import AllBanner from './page/admin/Banner/All_Banner';
import CreateBanner from './page/admin/Banner/Create_Banner';
import EditBanner from './page/admin/Banner/Edit_Banner';
import AllProductCategory from './page/admin/ProductCategory/All_ProductCategory';
import CreateProductCategory from './page/admin/ProductCategory/Create_ProductCategory';
import EditProductCategory from './page/admin/ProductCategory/Edit_ProductCategory';
import AllProvider from './page/admin/Provider/All_Provider';
import CreateProvider from './page/admin/Provider/Create_Provider';
import EditProvider from './page/admin/Provider/Edit_Provider';
import Login from './page/admin/Login';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* 1. Trang Đăng nhập tách biệt hoàn toàn */}
        <Route path="/admin/login" element={<Login />} />

        {/* 2. Cụm trang Admin dùng chung khung AdminLayout */}
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminDashboard />} />
          {/* Thêm các trang quản lý khác ở đây */}
          <Route path="menu" element={<Menu />} />
          <Route path="create-menu" element={<CreateMenu />} />
          <Route path="edit-menu/:id" element={<EditMenu />} />
          <Route path="banner" element={<AllBanner />} />
          <Route path="create-banner" element={<CreateBanner />} />
          <Route path="edit-banner/:id" element={<EditBanner />} />
          <Route path="product-category" element={<AllProductCategory />} />
          <Route path="create-product-category" element={<CreateProductCategory />} />
          <Route path="edit-product-category/:id" element={<EditProductCategory />} />
          <Route path="provider" element={<AllProvider />} />
          <Route path="create-provider" element={<CreateProvider />} />
          <Route path="edit-provider/:id" element={<EditProvider />} />
          <Route path="/admin/users" element={<UserManager />} />
        </Route>
        

        {/* Tự động chuyển hướng về /admin/login nếu truy cập trang không tồn tại */}
        {/* <Route path="*" element={<Navigate to="/admin/login" replace />} /> */}
      </Routes>
    </BrowserRouter>
  );
}

export default App;