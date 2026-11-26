import express from 'express';
import helmet from 'helmet';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import healthRoutes from './routes/health.routes.js';
import jdRoutes from './routes/jds.routes.js';
import profileRoutes from './routes/profile.routes.js';
import diagnoseRoutes from './routes/diagnose.routes.js';
import rewriteRoutes from './routes/rewrite.routes.js';
import ocrRoutes from './routes/ocr.routes.js';
import consultationRoutes from './routes/consultation.routes.js';
import interviewRoutes from './routes/interview.routes.js';
import applicationRoutes from './routes/application.routes.js';
import resumeRoutes from './routes/resume.routes.js';
import auditRoutes from './routes/audit.routes.js';
import evalRoutes from './routes/eval.routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDir = path.resolve(__dirname, '../client');
const app = express();

app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: false, limit: '2mb' }));

app.use('/api/health', healthRoutes);
app.use('/api/jds', jdRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/diagnose', diagnoseRoutes);
app.use('/api/rewrite', rewriteRoutes);
app.use('/api/ocr-jd', ocrRoutes);
app.use('/api/consultations', consultationRoutes);
app.use('/api/interviews', interviewRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/resume', resumeRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/eval-report', evalRoutes);

app.use('/api', notFoundHandler);
app.use(express.static(clientDir));
app.get('*', (req, res) => res.sendFile(path.join(clientDir, 'index.html')));
app.use(errorHandler);

export default app;