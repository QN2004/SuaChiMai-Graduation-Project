import express from 'express';
import { auth } from '../middlewares/auth.js';
import { callback, orderPaymentStatus, providers, startPayment } from '../controllers/payment.controller.js';

const router = express.Router();
router.get('/providers', providers);
router.post('/', auth, startPayment);
router.get('/order/:orderId', auth, orderPaymentStatus);
router.post('/:provider/callback', callback);
export default router;
