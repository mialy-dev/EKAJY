const express = require("express");
const router  = express.Router();
const {
  getAllRemarques,
  getRemarquesByAnnotation,
  getSuggestions,
  createRemarque,
  updateRemarque,
  deleteRemarque,
  uploadPhoto,
  getPhoto,
  deletePhoto,
} = require("../controllers/remarquesController");

router.get   ("/remarques",                            getAllRemarques);
router.get   ("/annotations/:annotationId/remarques",  getRemarquesByAnnotation);
router.get   ("/remarques/suggestions",                getSuggestions);          
router.post  ("/annotations/:annotationId/remarques",  createRemarque);
router.put   ("/remarques/:id",                        updateRemarque);
router.delete("/remarques/:id",                        deleteRemarque);
router.post  ("/remarques/:remarqueId/photos",         uploadPhoto);
router.get   ("/photos/:id",                           getPhoto);
router.delete("/photos/:id",                           deletePhoto);

module.exports = router;