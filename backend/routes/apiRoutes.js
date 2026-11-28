const express = require('express');
const salesController = require('../controllers/salesController');
const healthController = require('../controllers/healthController');

const router = express.Router();

router.get('/sales', salesController.getSales);
router.get('/health', healthController.getHealth);

module.exports = router;
