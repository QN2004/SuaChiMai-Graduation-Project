import express from 'express';
import { createBatch, listBatches, setBatchDiscount, updateBatch } from '../controllers/batch.controller.js';
import { adminOnly, auth, staffOnly } from '../middlewares/auth.js';

const router = express.Router();
router.get('/', auth, staffOnly, listBatches);
router.post('/', auth, staffOnly, createBatch);
router.put('/:id', auth, adminOnly, updateBatch);
router.put('/:id/discount', auth, adminOnly, setBatchDiscount);
export default router;
