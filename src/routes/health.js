import express from 'express';
import { LibreTranslateService } from '../services/libreTranslateService.js';
import { PiperTTSService } from '../services/piperTTSService.js';
import { WhisperService } from '../services/whisperService.js';
import { VideoService } from '../services/videoService.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import os from 'os';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// Health check principal del sistema
router.get('/', async (req, res) => {
  try {
    const healthData = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      services: {},
      system: {}
    };

    // Verificar servicios principales
    const checks = await Promise.allSettled([
      checkLibreTranslate(),
      checkPiperTTS(),
      checkWhisper(),
      checkFFmpeg(),
      checkDirectories(),
      getSystemInfo()
    ]);

    // Procesar resultados
    const [translateResult, piperResult, whisperResult, ffmpegResult, dirsResult, systemResult] = checks;

    healthData.services.libretranslate = translateResult.status === 'fulfilled' ? translateResult.value : { status: 'error', error: translateResult.reason?.message };
    healthData.services.piper = piperResult.status === 'fulfilled' ? piperResult.value : { status: 'error', error: piperResult.reason?.message };
    healthData.services.whisper = whisperResult.status === 'fulfilled' ? whisperResult.value : { status: 'error', error: whisperResult.reason?.message };
    healthData.services.ffmpeg = ffmpegResult.status === 'fulfilled' ? ffmpegResult.value : { status: 'error', error: ffmpegResult.reason?.message };
    healthData.services.directories = dirsResult.status === 'fulfilled' ? dirsResult.value : { status: 'error', error: dirsResult.reason?.message };
    healthData.system = systemResult.status === 'fulfilled' ? systemResult.value : { status: 'error', error: systemResult.reason?.message };

    // Determinar estado general
    const allServicesOk = Object.values(healthData.services).every(service => 
      service.status === 'available' || service.available === true
    );

    if (!allServicesOk) {
      healthData.status = 'degraded';
      return res.status(200).json(healthData);
    }

    res.json(healthData);

  } catch (error) {
    res.status(500).json({
      status: 'unhealthy',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Health check simple (para load balancers)
router.get('/simple', (req, res) => {
  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString()
  });
});

// Health check detallado de servicios individuales
router.get('/services', async (req, res) => {
  try {
    const services = {
      libretranslate: await checkLibreTranslate(),
      piper: await checkPiperTTS(),
      whisper: await checkWhisper(),
      ffmpeg: await checkFFmpeg()
    };

    res.json({
      status: 'ok',
      services: services,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      error: error.message
    });
  }
});

// Funciones de verificación individual
async function checkLibreTranslate() {
  try {
    const result = await LibreTranslateService.checkServiceAvailability();
    return {
      name: 'LibreTranslate',
      ...result,
      languages: LibreTranslateService.getSupportedLanguages()
    };
  } catch (error) {
    return {
      name: 'LibreTranslate',
      available: false,
      error: error.message
    };
  }
}

async function checkPiperTTS() {
  try {
    const result = await PiperTTSService.checkPiperAvailability();
    return {
      name: 'Piper TTS',
      ...result,
      voices: PiperTTSService.getAvailableVoices()
    };
  } catch (error) {
    return {
      name: 'Piper TTS',
      available: false,
      error: error.message
    };
  }
}

async function checkWhisper() {
  try {
    const modelAvailable = await WhisperService.checkModelAvailability('base');
    return {
      name: 'Whisper',
      available: modelAvailable,
      models: ['tiny', 'base', 'small', 'medium', 'large']
    };
  } catch (error) {
    return {
      name: 'Whisper',
      available: false,
      error: error.message
    };
  }
}

async function checkFFmpeg() {
  try {
    const { spawn } = await import('child_process');
    
    return new Promise((resolve) => {
      const ffmpeg = spawn('ffmpeg', ['-version']);
      let output = '';

      ffmpeg.stdout.on('data', (data) => {
        output += data.toString();
      });

      ffmpeg.on('close', (code) => {
        if (code === 0) {
          const version = output.split('\n')[0] || 'Unknown';
          resolve({
            name: 'FFmpeg',
            available: true,
            version: version
          });
        } else {
          resolve({
            name: 'FFmpeg',
            available: false,
            error: 'FFmpeg not available'
          });
        }
      });

      setTimeout(() => {
        ffmpeg.kill();
        resolve({
          name: 'FFmpeg',
          available: false,
          error: 'Timeout checking FFmpeg'
        });
      }, 5000);
    });
  } catch (error) {
    return {
      name: 'FFmpeg',
      available: false,
      error: error.message
    };
  }
}

async function checkDirectories() {
  const requiredDirs = [
    path.join(__dirname, '../../temp/audio'),
    path.join(__dirname, '../../temp/transcripts'),
    path.join(__dirname, '../../temp/translations'),
    path.join(__dirname, '../../temp/dubs'),
    path.join(__dirname, '../../uploads')
  ];

  const status = {};
  requiredDirs.forEach(dir => {
    const dirName = path.basename(dir);
    status[dirName] = {
      path: dir,
      exists: fs.existsSync(dir),
      writable: fs.existsSync(dir) ? fs.accessSync(dir, fs.constants.W_OK) : false
    };
  });

  return {
    name: 'Directories',
    available: Object.values(status).every(d => d.exists && d.writable),
    details: status
  };
}

async function getSystemInfo() {
  return {
    name: 'System',
    platform: os.platform(),
    arch: os.arch(),
    nodeVersion: process.version,
    memory: {
      total: os.totalmem(),
      free: os.freemem(),
      used: os.totalmem() - os.freemem()
    },
    cpu: {
      model: os.cpus()[0]?.model || 'Unknown',
      cores: os.cpus().length
    },
    disk: await getDiskUsage()
  };
}

async function getDiskUsage() {
  try {
    const stats = fs.statSync(__dirname);
    return {
      path: __dirname,
      available: 'N/A', // Requiere librería adicional
    };
  } catch (error) {
    return {
      error: error.message
    };
  }
}

export default router;