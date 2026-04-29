const { pool } = require('../config/database');

// =======================================
// PARTICIPER À UN SONDAGE
// POST /api/participations
// =======================================
const participer = async (req, res) => {
  const connection = await pool.getConnection();

  try {
    const { id_sondage, nom_repondant, reponses } = req.body;

    // Vérifier les champs obligatoires
    if (!id_sondage || !reponses || reponses.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'id_sondage et reponses sont obligatoires.'
      });
    }

    // Vérifier que le sondage existe et est publié
    const [sondages] = await connection.execute(
      'SELECT * FROM sondages WHERE id_sondage = ? AND statut = ?',
      [id_sondage, 'publie']
    );

    if (sondages.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Sondage introuvable ou non publié.'
      });
    }

    const sondage = sondages[0];

    // Vérifier date de fin
    if (sondage.date_fin && new Date(sondage.date_fin) < new Date()) {
      return res.status(400).json({
        success: false,
        message: 'Ce sondage est expiré.'
      });
    }

    // Vérifier si l'utilisateur a déjà participé
    if (req.user) {
      const [dejaParticipe] = await connection.execute(
        'SELECT id_participation FROM participations WHERE id_utilisateur = ? AND id_sondage = ?',
        [req.user.id_utilisateur, id_sondage]
      );

      if (dejaParticipe.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Vous avez déjà participé à ce sondage.'
        });
      }
    }

    // Récupérer toutes les questions du sondage
    const [questions] = await connection.execute(
      'SELECT * FROM questions WHERE id_sondage = ?',
      [id_sondage]
    );

    // Vérifier que toutes les questions obligatoires ont une réponse
    for (let question of questions) {
      if (question.est_obligatoire) {
        const reponse = reponses.find(r => r.id_question === question.id_question);
        if (!reponse) {
          return res.status(400).json({
            success: false,
            message: `La question "${question.texte_question}" est obligatoire.`
          });
        }
      }
    }

    // Démarrer une transaction
    await connection.beginTransaction();

    // Créer la participation
    const [participation] = await connection.execute(
      `INSERT INTO participations 
       (statut, nom_repondant, id_utilisateur, id_sondage) 
       VALUES ('complete', ?, ?, ?)`,
      [
        nom_repondant || null,
        req.user ? req.user.id_utilisateur : null,
        id_sondage
      ]
    );

    const id_participation = participation.insertId;

    // Sauvegarder chaque réponse
    for (let reponse of reponses) {
      const { id_question, texte_reponse, id_options } = reponse;

      // Vérifier que la question appartient au sondage
      const question = questions.find(q => q.id_question === id_question);
      if (!question) continue;

      // Insérer la réponse
      const [reponseResult] = await connection.execute(
        `INSERT INTO reponses 
         (texte_reponse, id_participation, id_question) 
         VALUES (?, ?, ?)`,
        [
          texte_reponse || null,
          id_participation,
          id_question
        ]
      );

      const id_reponse = reponseResult.insertId;

      // Si choix → sauvegarder les options choisies
      if (id_options && id_options.length > 0) {
        for (let id_option of id_options) {
          await connection.execute(
            'INSERT INTO reponse_options (id_reponse, id_option) VALUES (?, ?)',
            [id_reponse, id_option]
          );
        }
      }
    }

    // Valider la transaction
    await connection.commit();

    res.status(201).json({
      success: true,
      message: 'Participation enregistrée avec succès !',
      id_participation
    });

  } catch (error) {
    await connection.rollback();
    console.error('Erreur participation :', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la participation.'
    });
  } finally {
    connection.release();
  }
};

// =======================================
// VOIR LES RÉSULTATS D'UN SONDAGE
// GET /api/participations/sondage/:id
// =======================================
const getResultats = async (req, res) => {
  try {
    const { id } = req.params;

    // Vérifier que le sondage existe
    const [sondages] = await pool.execute(
      'SELECT * FROM sondages WHERE id_sondage = ?',
      [id]
    );

    if (sondages.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Sondage introuvable.'
      });
    }

    const sondage = sondages[0];

    // Vérifier les droits
    if (sondage.id_utilisateur !== req.user.id_utilisateur &&
        req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Vous n\'êtes pas autorisé à voir ces résultats.'
      });
    }

    // Nombre total de participations
    const [totalParticipations] = await pool.execute(
      'SELECT COUNT(*) as total FROM participations WHERE id_sondage = ?',
      [id]
    );

    // Récupérer les questions
    const [questions] = await pool.execute(
      'SELECT * FROM questions WHERE id_sondage = ? ORDER BY ordre',
      [id]
    );

    // Pour chaque question, récupérer les statistiques
    for (let question of questions) {

      if (question.type === 'texte_libre') {
        // Récupérer toutes les réponses texte
        const [reponsesTexte] = await pool.execute(
          `SELECT r.texte_reponse 
           FROM reponses r
           JOIN participations p ON r.id_participation = p.id_participation
           WHERE r.id_question = ? AND p.id_sondage = ?`,
          [question.id_question, id]
        );
        question.reponses = reponsesTexte.map(r => r.texte_reponse);

      } else {
        // Récupérer les options avec le nombre de votes
        const [options] = await pool.execute(
          `SELECT o.id_option, o.texte_option, o.ordre,
                  COUNT(ro.id_option) as nombre_votes
           FROM options o
           LEFT JOIN reponse_options ro ON o.id_option = ro.id_option
           WHERE o.id_question = ?
           GROUP BY o.id_option, o.texte_option, o.ordre
           ORDER BY o.ordre`,
          [question.id_question]
        );
        question.options = options;
      }
    }

    res.status(200).json({
      success: true,
      sondage: {
        id_sondage: sondage.id_sondage,
        titre: sondage.titre,
        statut: sondage.statut
      },
      total_participations: totalParticipations[0].total,
      questions
    });

  } catch (error) {
    console.error('Erreur résultats :', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur.'
    });
  }
};

// =======================================
// MES PARTICIPATIONS
// GET /api/participations/mes-participations
// =======================================
const getMesParticipations = async (req, res) => {
  try {
    const [participations] = await pool.execute(
      `SELECT p.*, s.titre as titre_sondage, s.statut as statut_sondage
       FROM participations p
       JOIN sondages s ON p.id_sondage = s.id_sondage
       WHERE p.id_utilisateur = ?
       ORDER BY p.date_soumission DESC`,
      [req.user.id_utilisateur]
    );

    res.status(200).json({
      success: true,
      count: participations.length,
      participations
    });

  } catch (error) {
    console.error('Erreur mes participations :', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur.'
    });
  }
};

module.exports = {
  participer,
  getResultats,
  getMesParticipations
};