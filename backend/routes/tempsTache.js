// routes/tempsTache.js
const express = require('express');
const router = express.Router();
const { calculerTempsTache } = require('../controllers/tempsTacheController');

router.get('/:projet_id', calculerTempsTache);

module.exports = router;