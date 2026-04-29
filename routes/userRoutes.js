const express = require('express');
const router = express.Router();
const {
  getUsers,
  getUser,
  changerRole,
  supprimerUser,
  getStatistiques
} = require('../controllers/userController');
const { protect, authorize } = require('../middleware/auth');

// Toutes les routes sont protégées et réservées à l'admin
router.use(protect);
router.use(authorize('admin'));

// GET /api/users/statistiques → Statistiques globales
router.get('/statistiques', getStatistiques);

// GET /api/users → Liste des utilisateurs
router.get('/', getUsers);

// GET /api/users/:id → Voir un utilisateur
router.get('/:id', getUser);

// PUT /api/users/:id/role → Changer le rôle
router.put('/:id/role', changerRole);

// DELETE /api/users/:id → Supprimer un utilisateur
router.delete('/:id', supprimerUser);

module.exports = router;