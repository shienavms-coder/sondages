const { pool } = require('../config/database');

// =======================================
// AJOUTER UNE QUESTION
// POST /api/questions
// =======================================
const ajouterQuestion = async (req, res) => {
  try {
    const { id_sondage, texte_question, type, ordre, est_obligatoire, options } = req.body;

    // Vérifier les champs obligatoires
    if (!id_sondage || !texte_question || !type) {
      return res.status(400).json({
        success: false,
        message: 'id_sondage, texte_question et type sont obligatoires.'
      });
    }

    // Vérifier que le type est valide
    const typesValides = ['choix_unique', 'choix_multiple', 'texte_libre'];
    if (!typesValides.includes(type)) {
      return res.status(400).json({
        success: false,
        message: 'Type invalide. Choisir : choix_unique, choix_multiple ou texte_libre.'
      });
    }

    // Vérifier que le sondage existe
    const [sondages] = await pool.execute(
      'SELECT * FROM sondages WHERE id_sondage = ?',
      [id_sondage]
    );

    if (sondages.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Sondage introuvable.'
      });
    }

    const sondage = sondages[0];

    // Vérifier que c'est le créateur ou admin
    if (sondage.id_utilisateur !== req.user.id_utilisateur &&
        req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Vous n\'êtes pas autorisé à modifier ce sondage.'
      });
    }

    // Vérifier que le sondage n'est pas publié
    if (sondage.statut === 'publie') {
      return res.status(400).json({
        success: false,
        message: 'Impossible d\'ajouter une question à un sondage publié.'
      });
    }

    // Insérer la question
    const [result] = await pool.execute(
      `INSERT INTO questions 
       (texte_question, type, ordre, est_obligatoire, id_sondage) 
       VALUES (?, ?, ?, ?, ?)`,
      [
        texte_question,
        type,
        ordre || 1,
        est_obligatoire !== undefined ? est_obligatoire : true,
        id_sondage
      ]
    );

    const id_question = result.insertId;

    // Si type choix → ajouter les options
    if (type !== 'texte_libre' && options && options.length > 0) {
      for (let i = 0; i < options.length; i++) {
        await pool.execute(
          'INSERT INTO options (texte_option, ordre, id_question) VALUES (?, ?, ?)',
          [options[i], i + 1, id_question]
        );
      }
    }

    // Récupérer la question avec ses options
    const [questions] = await pool.execute(
      'SELECT * FROM questions WHERE id_question = ?',
      [id_question]
    );

    const [optionsCreees] = await pool.execute(
      'SELECT * FROM options WHERE id_question = ? ORDER BY ordre',
      [id_question]
    );

    questions[0].options = optionsCreees;

    res.status(201).json({
      success: true,
      message: 'Question ajoutée avec succès !',
      question: questions[0]
    });

  } catch (error) {
    console.error('Erreur ajout question :', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur.'
    });
  }
};

// =======================================
// MODIFIER UNE QUESTION
// PUT /api/questions/:id
// =======================================
const modifierQuestion = async (req, res) => {
  try {
    const { id } = req.params;
    const { texte_question, ordre, est_obligatoire } = req.body;

    // Vérifier que la question existe
    const [questions] = await pool.execute(
      `SELECT q.*, s.id_utilisateur, s.statut 
       FROM questions q
       JOIN sondages s ON q.id_sondage = s.id_sondage
       WHERE q.id_question = ?`,
      [id]
    );

    if (questions.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Question introuvable.'
      });
    }

    const question = questions[0];

    // Vérifier que c'est le créateur ou admin
    if (question.id_utilisateur !== req.user.id_utilisateur &&
        req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Vous n\'êtes pas autorisé à modifier cette question.'
      });
    }

    // Vérifier que le sondage n'est pas publié
    if (question.statut === 'publie') {
      return res.status(400).json({
        success: false,
        message: 'Impossible de modifier une question d\'un sondage publié.'
      });
    }

    await pool.execute(
      `UPDATE questions 
       SET texte_question = ?, ordre = ?, est_obligatoire = ?
       WHERE id_question = ?`,
      [
        texte_question || question.texte_question,
        ordre || question.ordre,
        est_obligatoire !== undefined ? est_obligatoire : question.est_obligatoire,
        id
      ]
    );

    const [updated] = await pool.execute(
      'SELECT * FROM questions WHERE id_question = ?',
      [id]
    );

    res.status(200).json({
      success: true,
      message: 'Question modifiée avec succès !',
      question: updated[0]
    });

  } catch (error) {
    console.error('Erreur modification question :', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur.'
    });
  }
};

// =======================================
// SUPPRIMER UNE QUESTION
// DELETE /api/questions/:id
// =======================================
const supprimerQuestion = async (req, res) => {
  try {
    const { id } = req.params;

    const [questions] = await pool.execute(
      `SELECT q.*, s.id_utilisateur, s.statut 
       FROM questions q
       JOIN sondages s ON q.id_sondage = s.id_sondage
       WHERE q.id_question = ?`,
      [id]
    );

    if (questions.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Question introuvable.'
      });
    }

    const question = questions[0];

    // Vérifier que c'est le créateur ou admin
    if (question.id_utilisateur !== req.user.id_utilisateur &&
        req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Vous n\'êtes pas autorisé à supprimer cette question.'
      });
    }

    // Vérifier que le sondage n'est pas publié
    if (question.statut === 'publie') {
      return res.status(400).json({
        success: false,
        message: 'Impossible de supprimer une question d\'un sondage publié.'
      });
    }

    await pool.execute('DELETE FROM questions WHERE id_question = ?', [id]);

    res.status(200).json({
      success: true,
      message: 'Question supprimée avec succès !'
    });

  } catch (error) {
    console.error('Erreur suppression question :', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur.'
    });
  }
};

// =======================================
// AJOUTER UNE OPTION
// POST /api/questions/:id/options
// =======================================
const ajouterOption = async (req, res) => {
  try {
    const { id } = req.params;
    const { texte_option, ordre } = req.body;

    if (!texte_option) {
      return res.status(400).json({
        success: false,
        message: 'texte_option est obligatoire.'
      });
    }

    // Vérifier que la question existe
    const [questions] = await pool.execute(
      `SELECT q.*, s.id_utilisateur, s.statut 
       FROM questions q
       JOIN sondages s ON q.id_sondage = s.id_sondage
       WHERE q.id_question = ?`,
      [id]
    );

    if (questions.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Question introuvable.'
      });
    }

    const question = questions[0];

    // Vérifier que c'est pas texte_libre
    if (question.type === 'texte_libre') {
      return res.status(400).json({
        success: false,
        message: 'Impossible d\'ajouter une option à une question texte libre.'
      });
    }

    // Vérifier que c'est le créateur ou admin
    if (question.id_utilisateur !== req.user.id_utilisateur &&
        req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Vous n\'êtes pas autorisé.'
      });
    }

    const [result] = await pool.execute(
      'INSERT INTO options (texte_option, ordre, id_question) VALUES (?, ?, ?)',
      [texte_option, ordre || 1, id]
    );

    const [option] = await pool.execute(
      'SELECT * FROM options WHERE id_option = ?',
      [result.insertId]
    );

    res.status(201).json({
      success: true,
      message: 'Option ajoutée avec succès !',
      option: option[0]
    });

  } catch (error) {
    console.error('Erreur ajout option :', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur.'
    });
  }
};

// =======================================
// SUPPRIMER UNE OPTION
// DELETE /api/questions/:id/options/:idOption
// =======================================
const supprimerOption = async (req, res) => {
  try {
    const { idOption } = req.params;

    const [options] = await pool.execute(
      `SELECT o.*, s.id_utilisateur 
       FROM options o
       JOIN questions q ON o.id_question = q.id_question
       JOIN sondages s ON q.id_sondage = s.id_sondage
       WHERE o.id_option = ?`,
      [idOption]
    );

    if (options.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Option introuvable.'
      });
    }

    const option = options[0];

    // Vérifier que c'est le créateur ou admin
    if (option.id_utilisateur !== req.user.id_utilisateur &&
        req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Vous n\'êtes pas autorisé.'
      });
    }

    await pool.execute('DELETE FROM options WHERE id_option = ?', [idOption]);

    res.status(200).json({
      success: true,
      message: 'Option supprimée avec succès !'
    });

  } catch (error) {
    console.error('Erreur suppression option :', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur.'
    });
  }
};

module.exports = {
  ajouterQuestion,
  modifierQuestion,
  supprimerQuestion,
  ajouterOption,
  supprimerOption
};