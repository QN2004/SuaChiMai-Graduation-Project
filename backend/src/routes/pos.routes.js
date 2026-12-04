import { Router } from 'express';
import {
  addCashEntry, addCustomer, cashBook, catalog, closing, createPosSale, customerDetail, customers,
  posOverview, posReturn, posSale, posSales, resolveStockIssue, stream, summary, voidCashEntry, voidPosSale, zaloStart, zaloStatus
} from '../controllers/pos.controller.js';
import { adminOnly, auth, staffOnly } from '../middlewares/auth.js';

const router = Router();
router.get('/catalog', auth, staffOnly, catalog);
router.get('/stream', auth, staffOnly, stream);
router.get('/overview', auth, staffOnly, posOverview);
router.get('/summary', auth, staffOnly, summary);
router.post('/closings', auth, staffOnly, closing);
router.post('/zalopay', auth, staffOnly, zaloStart);
router.get('/zalopay/:txn', auth, staffOnly, zaloStatus);
router.get('/sales', auth, staffOnly, posSales);
router.post('/sales', auth, staffOnly, createPosSale);
router.get('/sales/:id', auth, staffOnly, posSale);
router.post('/sales/:id/returns', auth, staffOnly, posReturn);
router.post('/sales/:id/void', auth, adminOnly, voidPosSale);
router.post('/stock-issues/:id/resolve', auth, adminOnly, resolveStockIssue);
router.get('/customers', auth, staffOnly, customers);
router.post('/customers', auth, staffOnly, addCustomer);
router.get('/customers/:id', auth, staffOnly, customerDetail);
router.get('/cash', auth, staffOnly, cashBook);
router.post('/cash', auth, staffOnly, addCashEntry);
router.post('/cash/:id/void', auth, adminOnly, voidCashEntry);
export default router;
