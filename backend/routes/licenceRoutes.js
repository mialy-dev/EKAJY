const express = require('express');
const router = express.Router();

const licenceController = require('../controllers/licenceController');

router.post('/activer', licenceController.activerLicence);

module.exports = router;


// const express = require('express');
// const router = express.Router();
// const { activer } = require('../controllers/licenceController');

// router.post('/activer', activer);

// module.exports = router;
