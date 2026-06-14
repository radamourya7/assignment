import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middleware/authMiddleware';
import { uploadCsv, getSession, updateRow, commitSession } from '../controllers/importController';

// Ensure uploads dir
import fs from 'fs';
if (!fs.existsSync('uploads')) fs.mkdirSync('uploads');

const upload = multer({ dest: 'uploads/' });
const router = Router();

router.use(requireAuth);

router.post('/upload', upload.single('file'), uploadCsv);
router.get('/session/:id', getSession);
router.put('/review/:trackingId', updateRow);
router.post('/commit/:sessionId', commitSession);

export default router;
