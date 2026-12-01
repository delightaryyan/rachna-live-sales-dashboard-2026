const express = require('express');
const pageController = require('../controllers/pageController');
const auth = require('../middleware/auth');

const router = express.Router();

router.get('/', auth.requirePageAuth, pageController.getHome);
router.use(pageController.notFound);

module.exports = router;
