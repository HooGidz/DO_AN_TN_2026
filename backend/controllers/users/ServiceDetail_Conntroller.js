const pool = require("../../db");

const getServiceDetail = async (req, res) => {
  try {
    const { alias } = req.params;

    // Get single service by alias or service_id
    const serviceQuery = `
      SELECT 
        service.service_id AS "service_id", 
        service.alias AS "alias",
        service.category_id AS "category_id", 
        service.servicename AS "servicename", 
        service.subtitle AS "subtitle", 
        service.price AS "price", 
        service.pricesale AS "pricesale", 
        service.imagemain AS "imagemain", 
        service.badgetext AS "badgetext", 
        service.description AS "description", 
        service.sessions AS "sessions",
        service.star AS "star", 
        service.duration AS "duration", 
        service.bookingcount AS "bookingcount",
        category.categoryname AS "categoryname",
        category.alias AS "categoryalias"
      FROM tbl_clinicservice service 
      LEFT JOIN tbl_cliniccategory category ON category.category_id = service.category_id 
      WHERE (service.alias = $1 OR service.service_id::text = $1 OR service.servicename ILIKE $1) AND service.isactive = TRUE
      LIMIT 1
    `;
    const serviceResult = await pool.query(serviceQuery, [alias]);

    if (serviceResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Dịch vụ không tồn tại" });
    }

    const service = serviceResult.rows[0];

    // Fetch related services, suggested products, reviews, and questions in parallel
    const [relatedResult, productsResult, reviewsResult, questionsResult, imagesResult] = await Promise.all([
      pool.query(
        `SELECT service_id, alias, servicename, price, pricesale, imagemain, bookingcount, badgetext, star, sessions, duration
         FROM tbl_clinicservice
         WHERE category_id = $1 AND service_id != $2 AND isactive = TRUE
         LIMIT 4`,
        [service.category_id, service.service_id]
      ),
      pool.query(
        `SELECT product_id, name, price, pricesale, imagemain,alias, description, brand_id, star
         FROM tbl_product
         WHERE isactive = TRUE
         LIMIT 5`
      ),
      pool.query(
        `SELECT review.productreview_id, review.product_id, review.account_id,
                review.reviewername, review.reviewcontent, review.images,
                review.star, review.createddate, review.reply, review.replydate,
                review.service_id,
                account.fullname AS account_fullname,
                account.username AS account_username
         FROM tbl_productreview review
         LEFT JOIN tbl_account account ON account.account_id = review.account_id
         WHERE review.service_id = $1 AND review.isactive = TRUE
         ORDER BY review.createddate DESC NULLS LAST, review.productreview_id DESC`,
        [service.service_id]
      ),
      pool.query(
        `SELECT qa.qa_id, qa.product_id, qa.service_id, qa.account_id, qa.question,
                qa.answer, qa.createdat, qa.answeredat,
                account.fullname AS account_fullname,
                account.username AS account_username
         FROM tbl_productqa qa
         LEFT JOIN tbl_account account ON account.account_id = qa.account_id
         WHERE qa.service_id = $1 AND qa.isactive = TRUE
         ORDER BY qa.createdat DESC NULLS LAST, qa.qa_id DESC`,
        [service.service_id]
      ),
      pool.query( 
        `SELECT imageurl
         FROM tbl_productimage
         WHERE service_id = $1 AND isactive = TRUE
         ORDER BY image_id ASC`,
        [service.service_id]
      ),
    ]);

    const reviews = reviewsResult.rows;
    const questions = questionsResult.rows;
    const galleryImages = [
      service.imagemain,
      ...imagesResult.rows.map((row) => row.imageurl),
    ].filter(Boolean).filter((image, index, images) => images.indexOf(image) === index);

    res.json({
      success: true,
      data: {
        service: {
          ...service,
          galleryImages,
          reviews,
          questions,
          reviewCount: reviews.length,
          questionCount: questions.length,
        },
        relatedServices: relatedResult.rows,
        suggestedProducts: productsResult.rows
      }
    });
  } catch (err) {
    console.error("Lỗi khi lấy chi tiết dịch vụ:", err.message);
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getServiceDetail };
