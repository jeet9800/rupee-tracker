import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import authRoutes from './routes/auth.js';
import expensesRoutes from './routes/expenses.js';
import budgetRoutes from './routes/budget.js';
import groupsRoutes from './routes/groups.js';
import peopleRoutes from './routes/people.js';
import groupExpensesRoutes from './routes/groupExpenses.js';
import settlementsRoutes from './routes/settlements.js';
import groupBalancesRoutes from './routes/groupBalances.js';
import statsRoutes from './routes/stats.js';
import { errorHandler } from './middleware/errorHandler.js';
import { initSocket } from './services/socket.js';
import { migrateDefaultGroups } from './migrations/migrateDefaultGroups.js';

const app = express();

app.use(
  cors({
    origin: env.clientUrls,
  })
);
app.use(express.json());

app.get('/', (_req, res) => {
  res.json({ status: 'ok', service: 'rupee-tracker-api' });
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRoutes);
app.use('/api/expenses', expensesRoutes);
app.use('/api/budget', budgetRoutes);
app.use('/api/groups', groupsRoutes);
app.use('/api/people', peopleRoutes);
app.use('/api/group-expenses', groupExpensesRoutes);
app.use('/api/settlements', settlementsRoutes);
app.use('/api/group', groupBalancesRoutes);
app.use('/api/stats', statsRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use(errorHandler);

const httpServer = http.createServer(app);
initSocket(httpServer);

connectDB(env.mongoUri)
  .then(async () => {
    await migrateDefaultGroups();
    httpServer.listen(env.port, () => {
      console.log(`Server listening on http://localhost:${env.port}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
