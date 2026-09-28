const express = require('express');
const router = express.Router();
const {
	getBlogComments,
	getBlogCommentById,
	createBlogComment,
	updateBlogComment,
	deleteBlogComment,
} = require('../../controllers/admin/BlogComment_Controller');

router.get('/', getBlogComments);
router.get('/:id', getBlogCommentById);
router.post('/', createBlogComment);
router.put('/:id', updateBlogComment);
router.delete('/:id', deleteBlogComment);

module.exports = router;
