const express = require('express');
const pageController = require('../controllers/pageController');

const router = express.Router();

router.get('/', pageController.getHome);
router.use(pageController.notFound);

module.exports = router;
