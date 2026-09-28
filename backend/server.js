  const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();

app.use(cors());
app.use(express.json());
app.use('/media', express.static(path.join(__dirname, 'public', 'media')));

const authRoutes = require('./routes/Auth_Route');
const requireAdmin = require('./middleware/requireAdmin');
app.use('/api/auth', authRoutes);
app.use('/api', requireAdmin);

// Import và sử dụng Routes
const menuRoutes = require('./routes/Menu_Route');
app.use('/api/menu', menuRoutes);

const categoryRoutes = require('./routes/ProductCategory_Route');
app.use('/api/product-category', categoryRoutes);

const productRoutes = require('./routes/Product_Route');
app.use('/api/product', productRoutes);

const providerRoutes = require('./routes/Provider_Route');
app.use('/api/provider', providerRoutes);

const bannerRoutes = require('./routes/Banner_Route');
app.use('/api/banner', bannerRoutes);

const userRoutes = require('./routes/User_Route');
app.use('/api/user', userRoutes);

const roleRoutes = require('./routes/Role_Route');
app.use('/api/role', roleRoutes);

const contactRoutes = require('./routes/Contact_Route');
app.use('/api/contact', contactRoutes);

const blogRoutes = require('./routes/Blog_Route');
app.use('/api/blog', blogRoutes);

const blogCommentRoutes = require('./routes/BlogComment_Route');
app.use('/api/blog-comment', blogCommentRoutes);

const productReviewRoutes = require('./routes/ProductReview_Route');
app.use('/api/product-review', productReviewRoutes);

const inventoryRoutes = require('./routes/Inventory_Route');
app.use('/api/inventory', inventoryRoutes);

// Tương tự sau này bạn thêm các quản lý khác:
// const productRoutes = require('./routes/productRoutes');
// app.use('/api/product', productRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server Backend đang chạy tại http://localhost:${PORT}`);
});