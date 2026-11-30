const express = require("express");
const {
  getPublishedBlogs,
  getPublishedBlogBySlug,
  getPublishedBlogComments,
  createPublishedBlogComment,
} = require("../../controllers/users/Blog_Controller");
const requireUser = require("../../middleware/requireUser");

const router = express.Router();

const optionalUser = (req, res, next) => {
  if (!req.get("authorization")) return next();
  return requireUser(req, res, next);
};

router.get("/", getPublishedBlogs);
router.get("/:slug/comments", getPublishedBlogComments);
router.post("/:slug/comments", optionalUser, createPublishedBlogComment);
router.get("/:slug", getPublishedBlogBySlug);

module.exports = router;
