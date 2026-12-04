import express from 'express';
import { createStaff, listUsers, updateUserStatus } from '../controllers/user.controller.js';
import { adminOnly, auth } from '../middlewares/auth.js';

const router = express.Router();
router.get('/', auth, adminOnly, listUsers);
router.post('/staff', auth, adminOnly, createStaff);
router.put('/:id/status', auth, adminOnly, updateUserStatus);
export default router;
