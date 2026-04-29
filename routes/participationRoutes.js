const express = require('express');
const router = express.Router();
const {
  participer,
  getResultats,
  getMesParticipations
} = require('../controllers/participationController');
const { protect } = require('../middleware/auth');

// POST /api/participations → Participer à un sondage
router.post('/', participer);

// GET /api/participations/mes-participations → Mes participations
router.get('/mes-participations', protect, getMesParticipations);

// GET /api/participations/sondage/:id → Résultats d'un sondage
router.get('/sondage/:id', protect, getResultats);

module.exports = router;