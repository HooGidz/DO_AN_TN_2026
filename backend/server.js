  const express = require('express');
const cors = require('cors');
const path = require('path');
const { logExpressStartupDiagnostic } = require('./utils/startupDiagnostics');
const dotenvResult = require('dotenv').config();

logExpressStartupDiagnostic({
  dotenvLoadSucceeded: !dotenvResult.error,
});

const app = express();

app.use(cors());
const chatbotRoutes = require('./routes/users/Chatbot_Route');
app.use('/api/chatbot', chatbotRoutes);
app.use(express.json({ limit: '100kb' }));
app.use('/media', express.static(path.join(__dirname, 'public', 'media')));
app.use('/media', express.static(path.join(__dirname, 'routes', 'public', 'media')));

// User Routes
const userAuthRoutes = require('./routes/users/Auth_Route');
app.use('/api/user-auth', userAuthRoutes);
app.use('/api/user', userAuthRoutes);

const userInformationRoutes = require('./routes/users/UserInformation_Route');
app.use('/api/user', userInformationRoutes);

const searchRoutes = require('./routes/users/Search_Route');
app.use('/api/search', searchRoutes);

const homeRoutes = require('./routes/users/Home_Route');
app.use('/api/home', homeRoutes);

const layoutRoutes = require('./routes/users/Layout_Route');
app.use('/api/layout', layoutRoutes);

const serviceRoutes = require('./routes/users/Service_Route');
app.use('/api/services', serviceRoutes);

const serviceDetailRoutes = require('./routes/users/ServiceDetail_Route');
app.use('/api/services/detail', serviceDetailRoutes);

const userProductRoutes = require('./routes/users/Product_Route');
app.use('/api/products', userProductRoutes);

const userBlogRoutes = require('./routes/users/Blog_Route');
app.use('/api/blogs', userBlogRoutes);

const priceServiceRoutes = require('./routes/users/PriceService_Route');
app.use('/api/price-service', priceServiceRoutes);

const productDetailRoutes = require('./routes/users/ProductDetail_Route');
app.use('/api/product-detail', productDetailRoutes);
const userProductReviewRoutes = require('./routes/users/ProductReview_Route');
app.use('/api/product-review', userProductReviewRoutes);
const userProductQaRoutes = require('./routes/users/ProductQA_Route');
const cartRoutes = require('./routes/users/Cart_Route');
app.use('/api/cart', cartRoutes);
const userOrderRoutes = require('./routes/users/Order_Route');
app.use('/api/orders', userOrderRoutes);
const userAppointmentRoutes = require('./routes/users/Appointment_Route');
app.use('/api/appointment', userAppointmentRoutes);
const userContactRoutes = require('./routes/users/Contact_Route');
app.use('/api/contact', userContactRoutes);

const userAddressesRoutes = require('./routes/users/Checkout_Route');
app.use('/api/user-addresses', userAddressesRoutes);

const wishlistRoutes = require('./routes/users/Wishlist_Route');
app.use('/api/wishlist', wishlistRoutes);

const userBrandRoutes = require('./routes/users/Brand_Route');
app.use('/api/brands', userBrandRoutes);


app.use('/api/product-qa', userProductQaRoutes);


// Admin Routes
const authRoutes = require('./routes/admin/Auth_Route');
const requireAdmin = require('./middleware/requireAdmin');
app.use('/api/auth', authRoutes);
app.use('/api', requireAdmin);

// Import và sử dụng Routes
const menuRoutes = require('./routes/admin/Menu_Route');
app.use('/api/menu', menuRoutes);

const categoryRoutes = require('./routes/admin/ProductCategory_Route');
app.use('/api/product-category', categoryRoutes);

const brandRoutes = require('./routes/admin/Brand_Route');
app.use('/api/brand', brandRoutes);

const productRoutes = require('./routes/admin/Product_Route');
app.use('/api/product', productRoutes);

const providerRoutes = require('./routes/admin/Provider_Route');
app.use('/api/provider', providerRoutes);

const bannerRoutes = require('./routes/admin/Banner_Route');
app.use('/api/banner', bannerRoutes);

const userRoutes = require('./routes/admin/User_Route');
app.use('/api/user', userRoutes);

const roleRoutes = require('./routes/admin/Role_Route');
app.use('/api/role', roleRoutes);

const contactRoutes = require('./routes/admin/Contact_Route');
app.use('/api/contact', contactRoutes);

const blogRoutes = require('./routes/admin/Blog_Route');
app.use('/api/blog', blogRoutes);

const blogCommentRoutes = require('./routes/admin/BlogComment_Route');
app.use('/api/blog-comment', blogCommentRoutes);

const productReviewRoutes = require('./routes/admin/ProductReview_Route');
app.use('/api/product-review', productReviewRoutes);

const productQaRoutes = require('./routes/admin/ProductQA_Route');
app.use('/api/admin/product-qa', productQaRoutes);

const inventoryRoutes = require('./routes/admin/Inventory_Route');
app.use('/api/inventory', inventoryRoutes);

const dashboardRoutes = require('./routes/admin/Dashboard_Route');
app.use('/api/dashboard', dashboardRoutes);

const orderRoutes = require('./routes/admin/Order_Route');
app.use('/api/order', orderRoutes);

const clinicCategoryRoutes = require('./routes/admin/ClinicCategory_Route');
app.use('/api/clinic-category', clinicCategoryRoutes);
const clinicRoutes = require('./routes/admin/Clinic_Route');
app.use('/api/clinic', clinicRoutes);
const appointmentRoutes = require('./routes/admin/Appointment_Route');
app.use('/api/admin/appointments', appointmentRoutes);



// Tương tự sau này bạn thêm các quản lý khác:
// const productRoutes = require('./routes/productRoutes');
// app.use('/api/product', productRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server Backend đang chạy tại http://localhost:${PORT}`);
});
