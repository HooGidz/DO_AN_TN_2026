const fs = require('fs');
const path = require('path');
const pool = require('../../db');
const slugify = require('../../utils/slugify');

const uploadDirectory = path.join(__dirname, '..', 'public', 'media', 'banners');

const getBanners = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM tbl_banner ORDER BY position, banner_id');
    res.json(result.rows);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Lỗi Server khi lấy banner' });
  }
};

const getBannerById = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM tbl_banner WHERE banner_id = $1', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy banner' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Lỗi Server khi lấy banner' });
  }
};

const parseBannerData = (body) => {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const rawPosition = typeof body.position === 'string' ? body.position.trim() : body.position;
  const position = Number(rawPosition);
  return { title, rawPosition, position };
};

const validateBannerData = ({ title, rawPosition, position }) => {
  if (!title) return 'Tiêu đề banner không được để trống';
  if (rawPosition === '' || rawPosition === null || rawPosition === undefined || !Number.isInteger(position)) {
    return 'Vị trí banner phải là số nguyên';
  }
  return null;
};

const createBanner = async (req, res) => {
  try {
    const data = parseBannerData(req.body);
    const alias = slugify(data.title);
    const validationError = validateBannerData(data);
    if (validationError) return res.status(400).json({ message: validationError });
    if (!req.file) return res.status(400).json({ message: 'Vui lòng chọn ảnh banner' });

    const result = await pool.query(
      'INSERT INTO tbl_banner (title, alias, image, position, isactive) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [data.title, alias, `/media/banners/${req.file.filename}`, data.position, String(req.body.isactive) === '1']
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Lỗi Server khi thêm banner' });
  }
};

const updateBanner = async (req, res) => {
  try {
    const data = parseBannerData(req.body);
    const alias = slugify(data.title);
    const validationError = validateBannerData(data);
    if (validationError) return res.status(400).json({ message: validationError });

    const current = await pool.query('SELECT image FROM tbl_banner WHERE banner_id = $1', [req.params.id]);
    if (current.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy banner' });

    const image = req.file ? `/media/banners/${req.file.filename}` : current.rows[0].image;
    const result = await pool.query(
      'UPDATE tbl_banner SET title = $1, alias = $2, image = $3, position = $4, isactive = $5, modifieddate = CURRENT_TIMESTAMP WHERE banner_id = $6 RETURNING *',
      [data.title, alias, image, data.position, String(req.body.isactive) === '1', req.params.id]
    );

    if (req.file && current.rows[0].image && current.rows[0].image !== image) {
      const oldName = path.basename(current.rows[0].image);
      const oldPath = path.join(uploadDirectory, oldName);
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Lỗi Server khi cập nhật banner' });
  }
};

const deleteBanner = async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM tbl_banner WHERE banner_id = $1 RETURNING image', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy banner' });

    const image = result.rows[0].image;
    if (image) {
      const imagePath = path.join(uploadDirectory, path.basename(image));
      if (fs.existsSync(imagePath)) fs.unlinkSync(imagePath);
    }
    res.json({ message: 'Xóa banner thành công' });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Lỗi Server khi xóa banner' });
  }
};

module.exports = { getBanners, getBannerById, createBanner, updateBanner, deleteBanner };
