const express = require('express');
const pageController = require('../controllers/showgraphPageController');
const auth = require('../middleware/auth');

const router = express.Router();

router.get('/showgraph', auth.requirePageAuth, pageController.getShowGraph);

module.exports = router;
