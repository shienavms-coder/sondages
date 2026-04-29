const { pool } = require('../config/database');

// =======================================
// LISTE DES UTILISATEURS
// GET /api/users
// =======================================
const getUsers = async (req, res) => {
  try {
    const [users] = await pool.execute(
      `SELECT id_utilisateur, nom, email, role, date_inscription 
       FROM utilisateurs 
       ORDER BY date_inscription DESC`
    );

    res.status(200).json({
      success: true,
      count: users.length,
      users
    });

  } catch (error) {
    console.error('Erreur liste users :', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur.'
    });
  }
};

// =======================================
// VOIR UN UTILISATEUR
// GET /api/users/:id
// =======================================
const getUser = async (req, res) => {
  try {
    const { id } = req.params;

    const [users] = await pool.execute(
      `SELECT id_utilisateur, nom, email, role, date_inscription 
       FROM utilisateurs 
       WHERE id_utilisateur = ?`,
      [id]
    );

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Utilisateur introuvable.'
      });
    }

    // Récupérer les sondages de cet utilisateur
    const [sondages] = await pool.execute(
      `SELECT id_sondage, titre, statut, date_creation 
       FROM sondages 
       WHERE id_utilisateur = ?`,
      [id]
    );

    // Récupérer les participations
    const [participations] = await pool.execute(
      `SELECT p.id_participation, s.titre as titre_sondage, p.date_soumission
       FROM participations p
       JOIN sondages s ON p.id_sondage = s.id_sondage
       WHERE p.id_utilisateur = ?`,
      [id]
    );

    res.status(200).json({
      success: true,
      user: {
        ...users[0],
        sondages,
        participations
      }
    });

  } catch (error) {
    console.error('Erreur get user :', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur.'
    });
  }
};

// =======================================
// CHANGER LE RÔLE
// PUT /api/users/:id/role
// =======================================
const changerRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    // Vérifier le rôle
    const rolesValides = ['admin', 'createur', 'repondant'];
    if (!role || !rolesValides.includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Rôle invalide. Choisir : admin, createur ou repondant.'
      });
    }

    // Vérifier que l'utilisateur existe
    const [users] = await pool.execute(
      'SELECT * FROM utilisateurs WHERE id_utilisateur = ?',
      [id]
    );

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Utilisateur introuvable.'
      });
    }

    // Ne pas modifier son propre rôle
    if (parseInt(id) === req.user.id_utilisateur) {
      return res.status(400).json({
        success: false,
        message: 'Vous ne pouvez pas modifier votre propre rôle.'
      });
    }

    await pool.execute(
      'UPDATE utilisateurs SET role = ? WHERE id_utilisateur = ?',
      [role, id]
    );

    res.status(200).json({
      success: true,
      message: `Rôle changé en "${role}" avec succès !`
    });

  } catch (error) {
    console.error('Erreur changement rôle :', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur.'
    });
  }
};

// =======================================
// SUPPRIMER UN UTILISATEUR
// DELETE /api/users/:id
// =======================================
const supprimerUser = async (req, res) => {
  try {
    const { id } = req.params;

    // Ne pas supprimer son propre compte
    if (parseInt(id) === req.user.id_utilisateur) {
      return res.status(400).json({
        success: false,
        message: 'Vous ne pouvez pas supprimer votre propre compte.'
      });
    }

    const [users] = await pool.execute(
      'SELECT * FROM utilisateurs WHERE id_utilisateur = ?',
      [id]
    );

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Utilisateur introuvable.'
      });
    }

    await pool.execute(
      'DELETE FROM utilisateurs WHERE id_utilisateur = ?',
      [id]
    );

    res.status(200).json({
      success: true,
      message: 'Utilisateur supprimé avec succès !'
    });

  } catch (error) {
    console.error('Erreur suppression user :', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur.'
    });
  }
};

// =======================================
// STATISTIQUES GLOBALES
// GET /api/users/statistiques
// =======================================
const getStatistiques = async (req, res) => {
  try {
    const [totalUsers] = await pool.execute(
      'SELECT COUNT(*) as total FROM utilisateurs'
    );

    const [totalSondages] = await pool.execute(
      'SELECT COUNT(*) as total FROM sondages'
    );

    const [sondagesPublies] = await pool.execute(
      'SELECT COUNT(*) as total FROM sondages WHERE statut = "publie"'
    );

    const [totalParticipations] = await pool.execute(
      'SELECT COUNT(*) as total FROM participations'
    );

    const [userParRole] = await pool.execute(
      'SELECT role, COUNT(*) as total FROM utilisateurs GROUP BY role'
    );

    const [topSondages] = await pool.execute(
      `SELECT s.titre, COUNT(p.id_participation) as participations
       FROM sondages s
       LEFT JOIN participations p ON s.id_sondage = p.id_sondage
       GROUP BY s.id_sondage, s.titre
       ORDER BY participations DESC
       LIMIT 5`
    );

    res.status(200).json({
      success: true,
      statistiques: {
        total_utilisateurs: totalUsers[0].total,
        total_sondages: totalSondages[0].total,
        sondages_publies: sondagesPublies[0].total,
        total_participations: totalParticipations[0].total,
        utilisateurs_par_role: userParRole,
        top_5_sondages: topSondages
      }
    });

  } catch (error) {
    console.error('Erreur statistiques :', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur.'
    });
  }
};

module.exports = {
  getUsers,
  getUser,
  changerRole,
  supprimerUser,
  getStatistiques
};