const express = require('express');
const router = express.Router();
const {
  ajouterQuestion,
  modifierQuestion,
  supprimerQuestion,
  ajouterOption,
  supprimerOption
} = require('../controllers/questionController');
const { protect, authorize } = require('../middleware/auth');

// POST /api/questions → Ajouter une question
router.post('/', protect, authorize('createur', 'admin'), ajouterQuestion);

// PUT /api/questions/:id → Modifier une question
router.put('/:id', protect, authorize('createur', 'admin'), modifierQuestion);

// DELETE /api/questions/:id → Supprimer une question
router.delete('/:id', protect, authorize('createur', 'admin'), supprimerQuestion);

// POST /api/questions/:id/options → Ajouter une option
router.post('/:id/options', protect, authorize('createur', 'admin'), ajouterOption);

// DELETE /api/questions/:id/options/:idOption → Supprimer une option
router.delete('/:id/options/:idOption', protect, authorize('createur', 'admin'), supprimerOption);

module.exports = router;