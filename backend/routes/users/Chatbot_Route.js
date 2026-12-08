const express = require('express');
const { forwardChat } = require('../../controllers/users/Chatbot_Controller');
const { requireChatUser } = require('../../middleware/requireUser');

const router = express.Router();

router.post('/chat', requireChatUser, forwardChat);

module.exports = router;
