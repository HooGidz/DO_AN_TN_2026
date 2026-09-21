import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import AdminLayout from './page/admin/AdminLayout';
import AdminDashboard from './page/admin/AdminDashboard';
import UserManager from './page/admin/UserManager';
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
          <Route path="/admin/users" element={<UserManager />} />
        </Route>
        

        {/* Tự động chuyển hướng về /admin/login nếu truy cập trang không tồn tại */}
        <Route path="*" element={<Navigate to="/admin/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;