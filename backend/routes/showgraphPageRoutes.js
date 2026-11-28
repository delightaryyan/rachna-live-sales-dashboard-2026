const express = require('express');
const pageController = require('../controllers/showgraphPageController');

const router = express.Router();

router.get('/showgraph', pageController.getShowGraph);

module.exports = router;
