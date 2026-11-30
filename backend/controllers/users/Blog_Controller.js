const pool = require("../../db");

const getPublishedBlogs = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT blog_id, title, alias, image, description
       FROM tbl_blog
       WHERE isactive = TRUE
       ORDER BY blog_id DESC`,
    );
    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error("Lỗi khi tải danh sách bài viết:", error.message);
    res.status(500).json({ success: false, message: "Không thể tải danh sách bài viết" });
  }
};

const getPublishedBlogBySlug = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT blog_id, title, alias, image, description, detail
       FROM tbl_blog
       WHERE isactive = TRUE
         AND (alias = $1 OR blog_id::text = $1)
       LIMIT 1`,
      [req.params.slug],
    );
    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy bài viết.",
      });
    }
    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    console.error("Lỗi khi tải chi tiết bài viết:", error.message);
    res.status(500).json({
      success: false,
      message: "Không thể tải chi tiết bài viết",
    });
  }
};

const getPublishedBlogComments = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT comment.comment_id, comment.name, comment.createddate, comment.detail
       FROM tbl_blogcomment comment
       JOIN tbl_blog blog ON blog.blog_id = comment.blog_id
       WHERE blog.isactive = TRUE
         AND (blog.alias = $1 OR blog.blog_id::text = $1)
         AND comment.isactive = TRUE
       ORDER BY comment.createddate DESC NULLS LAST, comment.comment_id DESC`,
      [req.params.slug],
    );
    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error("Lỗi khi tải bình luận bài viết:", error.message);
    res.status(500).json({
      success: false,
      message: "Không thể tải bình luận bài viết",
    });
  }
};

const createPublishedBlogComment = async (req, res) => {
  const body = req.body || {};
  const name = req.user
    ? req.user.fullname || req.user.username || ""
    : typeof body.name === "string"
      ? body.name.trim()
      : "";
  const phone = req.user
    ? req.user.phone || ""
    : typeof body.phone === "string"
      ? body.phone.trim()
      : "";
  const email = req.user
    ? req.user.email || ""
    : typeof body.email === "string"
      ? body.email.trim()
      : "";
  const detail =
    typeof body.detail === "string" ? body.detail.trim() : "";

  if (!name) {
    return res
      .status(400)
      .json({ success: false, message: "Vui lòng nhập họ tên." });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res
      .status(400)
      .json({ success: false, message: "Email không hợp lệ." });
  }
  if (!detail) {
    return res.status(400).json({
      success: false,
      message: "Vui lòng nhập nội dung bình luận.",
    });
  }
  if (detail.length > 2500) {
    return res.status(400).json({
      success: false,
      message: "Nội dung bình luận không được vượt quá 2500 ký tự.",
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO tbl_blogcomment (blog_id, name, phone, email, detail, isactive)
       SELECT blog.blog_id, $2, NULLIF($3, ''), NULLIF($4, ''), $5, FALSE
       FROM tbl_blog blog
       WHERE blog.isactive = TRUE
         AND (blog.alias = $1 OR blog.blog_id::text = $1)
       RETURNING comment_id, name, createddate, detail`,
      [req.params.slug, name, phone, email, detail],
    );
    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy bài viết.",
      });
    }
    res.status(201).json({
      success: true,
      data: result.rows[0],
      message: "Bình luận đã được gửi và đang chờ duyệt.",
    });
  } catch (error) {
    console.error("Lỗi khi gửi bình luận bài viết:", error.message);
    res.status(500).json({
      success: false,
      message: "Không thể gửi bình luận. Vui lòng thử lại.",
    });
  }
};

module.exports = {
  getPublishedBlogs,
  getPublishedBlogBySlug,
  getPublishedBlogComments,
  createPublishedBlogComment,
};
