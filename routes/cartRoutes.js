// routes/cartRoutes.js
import express from 'express';
import { Cart, CartItem, Product } from '../models/index.js';
import authMiddleware from '../middleware/authMiddleware.js';
import sequelize from '../config/database.js';

const router = express.Router();

/**
 * Fonction utilitaire pour obtenir ou créer le panier d'un utilisateur
 */
const getOrCreateCart = async (userId) => {
  let cart = await Cart.findOne({
    where: { userId, status: 'active' }
  });

  if (!cart) {
    cart = await Cart.create({ userId, status: 'active' });
  }

  return cart;
};

/**
 * Fonction utilitaire pour calculer le total du panier
 */
const calculateCartTotal = async (cartId) => {
  const items = await CartItem.findAll({
    where: { cartId }
  });

  const subtotal = items.reduce((sum, item) => {
    return sum + (parseFloat(item.price) * item.quantity);
  }, 0);

  return {
    subtotal: subtotal.toFixed(2),
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0)
  };
};

/**
 * GET /api/cart
 * Récupérer le panier de l'utilisateur connecté
 */
router.get('/', authMiddleware, async (req, res) => {
  try {
    const cart = await getOrCreateCart(req.user.id);

    const items = await CartItem.findAll({
      where: { cartId: cart.id },
      include: [
        {
          model: Product,
          as: 'product',
          attributes: ['id', 'name', 'slug', 'price', 'stock', 'imageUrl', 'isActive']
        }
      ],
      order: [['createdAt', 'DESC']]
    });

    const totals = await calculateCartTotal(cart.id);

    res.json({
      success: true,
      data: {
        cart: {
          id: cart.id,
          status: cart.status,
          createdAt: cart.createdAt,
          updatedAt: cart.updatedAt
        },
        items: items.map(item => ({
          id: item.id,
          quantity: item.quantity,
          price: item.price,
          subtotal: (parseFloat(item.price) * item.quantity).toFixed(2),
          product: item.product
        })),
        totals: {
          subtotal: totals.subtotal,
          itemCount: totals.itemCount
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération du panier',
      error: error.message
    });
  }
});

/**
 * POST /api/cart/items
 * Ajouter un produit au panier
 */
router.post('/items', authMiddleware, async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const { productId, quantity = 1 } = req.body;

    // Validation
    if (!productId) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: 'Le productId est requis'
      });
    }

    if (quantity < 1) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: 'La quantité doit être au moins 1'
      });
    }

    // Vérifier que le produit existe et est actif
    const product = await Product.findByPk(productId);
    if (!product) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        message: 'Produit non trouvé'
      });
    }

    if (!product.isActive) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: 'Ce produit n\'est plus disponible'
      });
    }

    // Vérifier le stock disponible
    if (product.stock < quantity) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: `Stock insuffisant. Disponible: ${product.stock}`,
        availableStock: product.stock
      });
    }

    // Obtenir ou créer le panier
    const cart = await getOrCreateCart(req.user.id);

    // Vérifier si le produit est déjà dans le panier
    let cartItem = await CartItem.findOne({
      where: { cartId: cart.id, productId },
      transaction
    });

    if (cartItem) {
      // Mettre à jour la quantité
      const newQuantity = cartItem.quantity + quantity;

      // Vérifier le stock pour la nouvelle quantité
      if (product.stock < newQuantity) {
        await transaction.rollback();
        return res.status(400).json({
          success: false,
          message: `Stock insuffisant. Vous avez déjà ${cartItem.quantity} article(s) dans le panier. Stock disponible: ${product.stock}`,
          currentQuantity: cartItem.quantity,
          availableStock: product.stock
        });
      }

      cartItem.quantity = newQuantity;
      await cartItem.save({ transaction });
    } else {
      // Créer un nouvel item
      cartItem = await CartItem.create({
        cartId: cart.id,
        productId,
        quantity,
        price: product.price
      }, { transaction });
    }

    await transaction.commit();

    // Récupérer l'item avec le produit
    const itemWithProduct = await CartItem.findByPk(cartItem.id, {
      include: [
        {
          model: Product,
          as: 'product',
          attributes: ['id', 'name', 'slug', 'price', 'stock', 'imageUrl']
        }
      ]
    });

    // Calculer les totaux
    const totals = await calculateCartTotal(cart.id);

    res.status(201).json({
      success: true,
      message: cartItem.id !== itemWithProduct.id ? 'Quantité mise à jour' : 'Produit ajouté au panier',
      data: {
        item: {
          id: itemWithProduct.id,
          quantity: itemWithProduct.quantity,
          price: itemWithProduct.price,
          subtotal: (parseFloat(itemWithProduct.price) * itemWithProduct.quantity).toFixed(2),
          product: itemWithProduct.product
        },
        totals
      }
    });
  } catch (error) {
    await transaction.rollback();
    res.status(500).json({
      success: false,
      message: 'Erreur lors de l\'ajout au panier',
      error: error.message
    });
  }
});

/**
 * PUT /api/cart/items/:id
 * Mettre à jour la quantité d'un article du panier
 */
router.put('/items/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { quantity } = req.body;

    if (!quantity || quantity < 1) {
      return res.status(400).json({
        success: false,
        message: 'La quantité doit être au moins 1'
      });
    }

    // Obtenir le panier de l'utilisateur
    const cart = await getOrCreateCart(req.user.id);

    // Trouver l'item
    const cartItem = await CartItem.findOne({
      where: { id, cartId: cart.id },
      include: [
        {
          model: Product,
          as: 'product'
        }
      ]
    });

    if (!cartItem) {
      return res.status(404).json({
        success: false,
        message: 'Article non trouvé dans le panier'
      });
    }

    // Vérifier le stock
    if (cartItem.product.stock < quantity) {
      return res.status(400).json({
        success: false,
        message: `Stock insuffisant. Disponible: ${cartItem.product.stock}`,
        availableStock: cartItem.product.stock
      });
    }

    // Mettre à jour la quantité
    cartItem.quantity = quantity;
    await cartItem.save();

    // Calculer les totaux
    const totals = await calculateCartTotal(cart.id);

    res.json({
      success: true,
      message: 'Quantité mise à jour',
      data: {
        item: {
          id: cartItem.id,
          quantity: cartItem.quantity,
          price: cartItem.price,
          subtotal: (parseFloat(cartItem.price) * cartItem.quantity).toFixed(2),
          product: cartItem.product
        },
        totals
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la mise à jour',
      error: error.message
    });
  }
});

/**
 * DELETE /api/cart/items/:id
 * Retirer un article du panier
 */
router.delete('/items/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    // Obtenir le panier de l'utilisateur
    const cart = await getOrCreateCart(req.user.id);

    // Trouver et supprimer l'item
    const cartItem = await CartItem.findOne({
      where: { id, cartId: cart.id }
    });

    if (!cartItem) {
      return res.status(404).json({
        success: false,
        message: 'Article non trouvé dans le panier'
      });
    }

    await cartItem.destroy();

    // Calculer les nouveaux totaux
    const totals = await calculateCartTotal(cart.id);

    res.json({
      success: true,
      message: 'Article retiré du panier',
      data: {
        totals
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la suppression',
      error: error.message
    });
  }
});

/**
 * DELETE /api/cart
 * Vider complètement le panier
 */
router.delete('/', authMiddleware, async (req, res) => {
  try {
    // Obtenir le panier de l'utilisateur
    const cart = await getOrCreateCart(req.user.id);

    // Supprimer tous les items
    await CartItem.destroy({
      where: { cartId: cart.id }
    });

    res.json({
      success: true,
      message: 'Panier vidé avec succès',
      data: {
        totals: {
          subtotal: '0.00',
          itemCount: 0
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors du vidage du panier',
      error: error.message
    });
  }
});

export default router;
