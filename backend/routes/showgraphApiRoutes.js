const express = require('express');
const salesController = require('../controllers/showgraphSalesController');
const healthController = require('../controllers/showgraphHealthController');

const router = express.Router();

router.get('/sales', salesController.getSales);
router.get('/health', healthController.getHealth);

module.exports = router;
