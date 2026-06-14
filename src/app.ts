import express from 'express';
import cors from 'cors';

import authRoutes from './routes/authRoutes';
import groupRoutes from './routes/groupRoutes';

const app = express();

app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/groups', groupRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: "ok" });
});

export default app;
