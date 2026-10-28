const fs = require("fs");
const path = require("path");
const pool = require("../../db");
const slugify = require("../../utils/slugify");

const ClinicService = "tbl_clinicservice";
const table = ClinicService;

const uploadDirectory = path.join(__dirname, '..', '..', 'public', 'media');
const clinicDirectory = path.join(uploadDirectory, 'clinic');

const removeClinicImage = (imagePath) => {
	if (!imagePath) return;
	const filename = path.basename(imagePath);
	[uploadDirectory, clinicDirectory].forEach((directory) => {
		fs.unlink(path.join(directory, filename), (err) => {
			if (err && err.code !== 'ENOENT') console.error(err.message);
		});
	});
};

const getClinicServices = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM ${table} ORDER BY service_id ASC`,
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: "Lỗi Server khi lấy danh sách dịch vụ phòng khám" });
  }
};

const getClinicServiceById = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM ${table} WHERE service_id = $1`,
      [req.params.id],
    );
    if (!result.rows.length) {
      return res
        .status(404)
        .json({ message: "Không tìm thấy dịch vụ phòng khám" });
    }
    const service = result.rows[0];

    const subImagesResult = await pool.query(
      'SELECT image_id, imageurl, isactive FROM tbl_productimage WHERE product_id = $1 AND isactive = TRUE ORDER BY image_id ASC',
      [req.params.id]
    );
    service.sub_images = subImagesResult.rows;

    res.json(service);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: "Lỗi Server khi lấy thông tin dịch vụ phòng khám" });
  }
};

const parseData = (body, req) => {
  const servicename =
    typeof body.servicename === "string" && body.servicename.trim()
      ? body.servicename.trim()
      : typeof body.name === "string" && body.name.trim()
      ? body.name.trim()
      : typeof body.title === "string" && body.title.trim()
      ? body.title.trim()
      : "";

  const category_id =
    body.category_id !== undefined && body.category_id !== null && body.category_id !== ""
      ? Number(body.category_id)
      : body.categoryId !== undefined && body.categoryId !== null && body.categoryId !== ""
      ? Number(body.categoryId)
      : null;

  const servicecode =
    typeof body.servicecode === "string" && body.servicecode.trim()
      ? body.servicecode.trim()
      : null;

  const subtitle =
    typeof body.subtitle === "string" && body.subtitle.trim()
      ? body.subtitle.trim()
      : null;

  const alias =
    body.alias && typeof body.alias === "string" && body.alias.trim()
      ? slugify(body.alias.trim())
      : slugify(servicename);

  const price =
    body.price !== undefined && body.price !== null && body.price !== ""
      ? Number(body.price)
      : 0;

  const pricesale =
    body.pricesale !== undefined && body.pricesale !== null && body.pricesale !== ""
      ? Number(body.pricesale)
      : null;

  const sessions =
    typeof body.sessions === "string" && body.sessions.trim()
      ? body.sessions.trim()
      : null;

  const duration =
    typeof body.duration === "string" && body.duration.trim()
      ? body.duration.trim()
      : null;

  const badgetext =
    typeof body.badgetext === "string" && body.badgetext.trim()
      ? body.badgetext.trim()
      : null;

  const imagemain = req && req.file ? `/media/clinic/${req.file.filename}` : (
    typeof body.imagemain === "string" && body.imagemain.trim()
      ? body.imagemain.trim()
      : typeof body.image === "string" && body.image.trim()
      ? body.image.trim()
      : null
  );

  const star =
    body.star !== undefined && body.star !== null && body.star !== ""
      ? Number(body.star)
      : 5.0;

  const bookingcount =
    body.bookingcount !== undefined && body.bookingcount !== null && body.bookingcount !== ""
      ? Number(body.bookingcount)
      : 0;

  const description =
    typeof body.description === "string" && body.description.trim()
      ? body.description.trim()
      : null;

  const technologydetail =
    typeof body.technologydetail === "string" && body.technologydetail.trim()
      ? body.technologydetail.trim()
      : null;

  const isfeatured =
    body.isfeatured === true ||
    body.isfeatured === 1 ||
    ["true", "1"].includes(String(body.isfeatured).toLowerCase());

  const isactive =
    body.isactive === undefined
      ? true
      : body.isactive === true ||
        body.isactive === 1 ||
        ["true", "1"].includes(String(body.isactive).toLowerCase());

  return {
    servicename,
    category_id,
    servicecode,
    subtitle,
    alias,
    price,
    pricesale,
    sessions,
    duration,
    badgetext,
    imagemain,
    star,
    bookingcount,
    description,
    technologydetail,
    isfeatured,
    isactive,
  };
};
const createClinicService = async (req, res) => {
  const data = parseData(req.body, req);
  if (!data.servicename) {
    return res
      .status(400)
      .json({ message: "Tên dịch vụ không được để trống" });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `INSERT INTO ${table} (
        category_id, servicecode, servicename, subtitle, alias,
        price, pricesale, sessions, duration, badgetext,
        imagemain, star, bookingcount, description, technologydetail,
        isfeatured, isactive, createdat, updatedat
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) RETURNING *`,
      [
        data.category_id,
        data.servicecode,
        data.servicename,
        data.subtitle,
        data.alias,
        data.price,
        data.pricesale,
        data.sessions,
        data.duration,
        data.badgetext,
        data.imagemain,
        data.star,
        data.bookingcount,
        data.description,
        data.technologydetail,
        data.isfeatured,
        data.isactive,
      ],
    );

    const clinicService = result.rows[0];
    const serviceId = clinicService.service_id;

    const subImages = req.files?.sub_images || [];
    for (const file of subImages) {
      await client.query(
        'INSERT INTO tbl_productimage (product_id, imageurl, isactive) VALUES ($1, $2, TRUE)',
        [serviceId, `/media/clinic/${file.filename}`]
      );
    }

    await client.query('COMMIT');
    res.status(201).json(clinicService);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err.message);
    if (err.code === "23505") {
      return res.status(409).json({ message: "Dịch vụ phòng khám đã tồn tại" });
    }
    res.status(500).json({ message: "Lỗi Server khi thêm dịch vụ phòng khám" });
  } finally {
    client.release();
  }
};

const updateClinicService = async (req, res) => {
  const data = parseData(req.body, req);
  if (!data.servicename) {
    return res
      .status(400)
      .json({ message: "Tên dịch vụ không được để trống" });
  }

  let deletedSubImageIds = [];
  try {
    if (req.body.deleted_sub_image_ids) {
      deletedSubImageIds = JSON.parse(req.body.deleted_sub_image_ids);
    }
  } catch (e) {}

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `UPDATE ${table} SET
        category_id = $1,
        servicecode = $2,
        servicename = $3,
        subtitle = $4,
        alias = $5,
        price = $6,
        pricesale = $7,
        sessions = $8,
        duration = $9,
        badgetext = $10,
        imagemain = COALESCE($11, imagemain),
        star = $12,
        bookingcount = $13,
        description = $14,
        technologydetail = $15,
        isfeatured = $16,
        isactive = $17,
        updatedat = CURRENT_TIMESTAMP
      WHERE service_id = $18 RETURNING *`,
      [
        data.category_id,
        data.servicecode,
        data.servicename,
        data.subtitle,
        data.alias,
        data.price,
        data.pricesale,
        data.sessions,
        data.duration,
        data.badgetext,
        data.imagemain,
        data.star,
        data.bookingcount,
        data.description,
        data.technologydetail,
        data.isfeatured,
        data.isactive,
        req.params.id,
      ],
    );
    if (!result.rows.length) {
      await client.query('ROLLBACK');
      return res
        .status(404)
        .json({ message: "Không tìm thấy dịch vụ phòng khám" });
    }

    if (deletedSubImageIds.length > 0) {
      const deletedImgs = await client.query(
        'DELETE FROM tbl_productimage WHERE product_id = $1 AND image_id = ANY($2::integer[]) RETURNING imageurl',
        [req.params.id, deletedSubImageIds]
      );
      deletedImgs.rows.forEach((row) => removeClinicImage(row.imageurl));
    }

    const subImages = req.files?.sub_images || [];
    for (const file of subImages) {
      await client.query(
        'INSERT INTO tbl_productimage (product_id, imageurl, isactive) VALUES ($1, $2, TRUE)',
        [req.params.id, `/media/clinic/${file.filename}`]
      );
    }

    await client.query('COMMIT');
    res.json(result.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err.message);
    if (err.code === "23505") {
      return res.status(409).json({ message: "Dịch vụ phòng khám đã tồn tại" });
    }
    res.status(500).json({ message: "Lỗi Server khi cập nhật dịch vụ phòng khám" });
  } finally {
    client.release();
  }
};

const deleteClinicService = async (req, res) => {
  try {
    const subImagesResult = await pool.query('SELECT imageurl FROM tbl_productimage WHERE product_id = $1', [req.params.id]);
    subImagesResult.rows.forEach((row) => removeClinicImage(row.imageurl));
    await pool.query('DELETE FROM tbl_productimage WHERE product_id = $1', [req.params.id]);

    const result = await pool.query(
      `DELETE FROM ${table} WHERE service_id = $1 RETURNING service_id, imagemain`,
      [req.params.id],
    );
    if (!result.rows.length) {
      return res
        .status(404)
        .json({ message: "Không tìm thấy dịch vụ phòng khám" });
    }
    if (result.rows[0].imagemain) {
      removeClinicImage(result.rows[0].imagemain);
    }
    res.json({
      message: "Xóa dịch vụ phòng khám thành công",
      service_id: result.rows[0].service_id,
    });
  } catch (err) {
    console.error(err.message);
    if (err.code === "23503") {
      return res
        .status(409)
        .json({ message: "Không thể xóa dịch vụ đang được sử dụng" });
    }
    res.status(500).json({ message: "Lỗi Server khi xóa dịch vụ phòng khám" });
  }
};

module.exports = {
  ClinicService,
  getClinicServices,
  getClinicServiceById,
  createClinicService,
  updateClinicService,
  deleteClinicService,
  // Alias tương thích
  getClinicCategories: getClinicServices,
  getClinicCategoryById: getClinicServiceById,
  createClinicCategory: createClinicService,
  updateClinicCategory: updateClinicService,
  deleteClinicCategory: deleteClinicService,
};
