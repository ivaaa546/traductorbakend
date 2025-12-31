import express from 'express';
import {
  uploadVideo,
  processVideo,
  downloadVideo,
  getProcessStatus,
  getAllProcesses
} from '../controllers/videoController.js';
import { upload } from '../middleware/upload.js';

const router = express.Router();

// Ruta para subir videos
router.post('/upload', upload.single('video'), uploadVideo);

// Ruta para procesar video (acepta both JSON y form-data)
router.post('/process', upload.fields([
  { name: 'filename', maxCount: 1 },
  { name: 'targetLanguage', maxCount: 1 },
  { name: 'sourceLanguage', maxCount: 1 },
  { name: 'enableTranslation', maxCount: 1 },
  { name: 'enableDubbing', maxCount: 1 }
]), processVideo);

// Ruta para descargar video procesado
router.get('/download/:filename', downloadVideo);

// Ruta para verificar estado del proceso
router.get('/status/:processId', getProcessStatus);

// Ruta para obtener todos los procesos (opcional)
router.get('/processes', getAllProcesses);

export default router;