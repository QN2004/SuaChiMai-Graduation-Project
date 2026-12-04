import express from 'express';
import { auth, staffOnly } from '../middlewares/auth.js';
import { cancelOrder, createOrder, previewOrder, getOrder, listOrders, myOrders, storeStatus, updateStatus } from '../controllers/order.controller.js';

const router = express.Router();
router.get('/', auth, staffOnly, listOrders);
router.get('/my-orders', auth, myOrders);
router.get('/store-status', storeStatus);
router.get('/:id', auth, getOrder);
router.post('/preview', previewOrder);
router.post('/', auth, createOrder);
router.put('/:id/status', auth, staffOnly, updateStatus);
router.put('/:id/cancel', auth, cancelOrder);
export default router;
