  const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();

app.use(cors());
app.use(express.json());

// Import và sử dụng Routes
const menuRoutes = require('./routes/Menu_Route');
app.use('/api/menu', menuRoutes);

// Tương tự sau này bạn thêm các quản lý khác:
// const productRoutes = require('./routes/productRoutes');
// app.use('/api/product', productRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server Backend đang chạy tại http://localhost:${PORT}`);
});