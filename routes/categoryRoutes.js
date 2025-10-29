// routes/categoryRoutes.js
import express from 'express';
import { Category, Product } from '../models/index.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { requireAdmin } from '../middleware/roleMiddleware.js';
import { Op } from 'sequelize';

const router = express.Router();

/**
 * GET /api/categories
 * Liste de toutes les catégories
 */
router.get('/', async (req, res) => {
  try {
    const { isActive, includeProducts } = req.query;

    const where = {};

    if (isActive !== undefined) {
      where.isActive = isActive === 'true';
    }

    const includeOptions = [];

    // Inclure les produits si demandé
    if (includeProducts === 'true') {
      includeOptions.push({
        model: Product,
        as: 'products',
        attributes: ['id', 'name', 'slug', 'price', 'stock', 'imageUrl', 'isActive'],
        where: { isActive: true },
        required: false // LEFT JOIN pour inclure catégories sans produits
      });
    }

    const categories = await Category.findAll({
      where,
      include: includeOptions,
      order: [['name', 'ASC']]
    });

    // Compter les produits pour chaque catégorie
    const categoriesWithCount = await Promise.all(
      categories.map(async (category) => {
        const productCount = await Product.count({
          where: { categoryId: category.id, isActive: true }
        });
        return {
          ...category.toJSON(),
          productCount
        };
      })
    );

    res.json({
      success: true,
      data: categoriesWithCount
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération des catégories',
      error: error.message
    });
  }
});

/**
 * GET /api/categories/:id
 * Détails d'une catégorie avec ses produits
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      page = 1,
      limit = 10,
      sortBy = 'createdAt',
      order = 'DESC'
    } = req.query;

    const category = await Category.findByPk(id);

    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Catégorie non trouvée'
      });
    }

    // Pagination des produits
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const { count, rows: products } = await Product.findAndCountAll({
      where: { categoryId: id },
      limit: parseInt(limit),
      offset,
      order: [[sortBy, order.toUpperCase()]]
    });

    res.json({
      success: true,
      data: {
        category,
        products,
        pagination: {
          total: count,
          page: parseInt(page),
          limit: parseInt(limit),
          totalPages: Math.ceil(count / parseInt(limit))
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération de la catégorie',
      error: error.message
    });
  }
});

/**
 * GET /api/categories/slug/:slug
 * Récupérer une catégorie par son slug
 */
router.get('/slug/:slug', async (req, res) => {
  try {
    const { slug } = req.params;

    const category = await Category.findOne({
      where: { slug },
      include: [
        {
          model: Product,
          as: 'products',
          attributes: ['id', 'name', 'slug', 'price', 'stock', 'imageUrl', 'isFeatured'],
          where: { isActive: true },
          required: false
        }
      ]
    });

    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Catégorie non trouvée'
      });
    }

    const productCount = await Product.count({
      where: { categoryId: category.id, isActive: true }
    });

    res.json({
      success: true,
      data: {
        ...category.toJSON(),
        productCount
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération de la catégorie',
      error: error.message
    });
  }
});

/**
 * POST /api/categories
 * Créer une nouvelle catégorie (Admin uniquement)
 */
router.post('/', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const { name, description, slug, imageUrl, isActive } = req.body;

    // Validation des champs requis
    if (!name || !slug) {
      return res.status(400).json({
        success: false,
        message: 'Les champs name et slug sont requis'
      });
    }

    // Vérifier si le slug existe déjà
    const existingCategory = await Category.findOne({ where: { slug } });
    if (existingCategory) {
      return res.status(409).json({
        success: false,
        message: 'Une catégorie avec ce slug existe déjà'
      });
    }

    // Vérifier si le nom existe déjà
    const existingName = await Category.findOne({ where: { name } });
    if (existingName) {
      return res.status(409).json({
        success: false,
        message: 'Une catégorie avec ce nom existe déjà'
      });
    }

    // Créer la catégorie
    const category = await Category.create({
      name,
      description,
      slug,
      imageUrl,
      isActive: isActive !== undefined ? isActive : true
    });

    res.status(201).json({
      success: true,
      message: 'Catégorie créée avec succès',
      data: category
    });
  } catch (error) {
    // Gestion des erreurs de validation Sequelize
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({
        success: false,
        message: 'Erreur de validation',
        errors: error.errors.map(e => e.message)
      });
    }

    res.status(500).json({
      success: false,
      message: 'Erreur lors de la création de la catégorie',
      error: error.message
    });
  }
});

/**
 * PUT /api/categories/:id
 * Mettre à jour une catégorie (Admin uniquement)
 */
router.put('/:id', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, slug, imageUrl, isActive } = req.body;

    const category = await Category.findByPk(id);

    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Catégorie non trouvée'
      });
    }

    // Vérifier si le slug est modifié et existe déjà
    if (slug && slug !== category.slug) {
      const existingCategory = await Category.findOne({ where: { slug } });
      if (existingCategory) {
        return res.status(409).json({
          success: false,
          message: 'Une catégorie avec ce slug existe déjà'
        });
      }
    }

    // Vérifier si le nom est modifié et existe déjà
    if (name && name !== category.name) {
      const existingName = await Category.findOne({ where: { name } });
      if (existingName) {
        return res.status(409).json({
          success: false,
          message: 'Une catégorie avec ce nom existe déjà'
        });
      }
    }

    // Mettre à jour la catégorie
    await category.update({
      name: name !== undefined ? name : category.name,
      description: description !== undefined ? description : category.description,
      slug: slug !== undefined ? slug : category.slug,
      imageUrl: imageUrl !== undefined ? imageUrl : category.imageUrl,
      isActive: isActive !== undefined ? isActive : category.isActive
    });

    // Compter les produits
    const productCount = await Product.count({
      where: { categoryId: category.id }
    });

    res.json({
      success: true,
      message: 'Catégorie mise à jour avec succès',
      data: {
        ...category.toJSON(),
        productCount
      }
    });
  } catch (error) {
    // Gestion des erreurs de validation Sequelize
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({
        success: false,
        message: 'Erreur de validation',
        errors: error.errors.map(e => e.message)
      });
    }

    res.status(500).json({
      success: false,
      message: 'Erreur lors de la mise à jour de la catégorie',
      error: error.message
    });
  }
});

/**
 * DELETE /api/categories/:id
 * Supprimer une catégorie (soft delete) (Admin uniquement)
 */
router.delete('/:id', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const category = await Category.findByPk(id);

    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Catégorie non trouvée'
      });
    }

    // Vérifier s'il y a des produits dans cette catégorie
    const productCount = await Product.count({
      where: { categoryId: id }
    });

    if (productCount > 0) {
      return res.status(400).json({
        success: false,
        message: `Impossible de supprimer cette catégorie, elle contient ${productCount} produit(s)`,
        productCount
      });
    }

    // Soft delete
    await category.destroy();

    res.json({
      success: true,
      message: 'Catégorie supprimée avec succès'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la suppression de la catégorie',
      error: error.message
    });
  }
});

export default router;
