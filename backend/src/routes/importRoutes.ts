import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middleware/authMiddleware';
import { uploadCsv, getSession, reviewRow, commitSession } from '../controllers/importController';

// Ensure uploads dir
import fs from 'fs';
if (!fs.existsSync('uploads')) fs.mkdirSync('uploads');

const upload = multer({ dest: 'uploads/' });
const router = Router();

router.use(requireAuth);

router.post('/upload/:groupId', upload.single('csvFile'), uploadCsv);
router.get('/preview/:sessionId', getSession);
router.put('/review/:trackingId', reviewRow);
router.post('/commit/:sessionId', commitSession);

export default router;
