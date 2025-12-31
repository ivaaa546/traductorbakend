import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { config } from 'dotenv';
import fs from 'fs';

config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet());
app.use(cors());
app.use(morgan('combined'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Importar rutas
import videoRoutes from './routes/videoRoutes.js';
import healthRoutes from './routes/health.js';
import cleanupRoutes from './routes/cleanupRoutes.js';
import { CleanupService } from './services/cleanupService.js';

// Iniciar limpieza automática
CleanupService.startAutoCleanup();

// Routes
app.get('/', (req, res) => {
    res.json({ message: 'Traductor API Server' });
});

app.use('/health', healthRoutes);
app.use('/api/video', videoRoutes);
app.use('/api/cleanup', cleanupRoutes);

app.listen(PORT, () => {
    console.log(`Servidor corriendo en el puerto ${PORT}`);
});

export default app;