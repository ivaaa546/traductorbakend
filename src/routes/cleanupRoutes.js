import express from 'express';
import { CleanupService } from '../services/cleanupService.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// POST /api/cleanup/perform - Limpieza manual
router.post('/perform', async (req, res) => {
  try {
    const { 
      force = false, 
      directories = ['temp', 'uploads'],
      maxAgeHours 
    } = req.body;

    console.log(`🧹 Iniciando limpieza manual (force: ${force}, dirs: ${directories.join(', ')})`);

    let result;
    if (force) {
      // Limpieza forzada (elimina todo lo que pueda)
      result = await CleanupService.forceCleanup(directories);
    } else {
      // Limpieza normal (respeta tiempos de retención)
      const options = maxAgeHours ? {
        retention: {
          tempFiles: maxAgeHours,
          transcripts: maxAgeHours,
          translations: maxAgeHours,
          audioDubs: maxAgeHours,
          uploads: maxAgeHours,
          processes: maxAgeHours
        }
      } : {};
      
      result = await CleanupService.performFullCleanup(options);
    }

    res.json({
      success: true,
      message: 'Limpieza completada exitosamente',
      result: result,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('❌ Error en limpieza manual:', error.message);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// GET /api/cleanup/stats - Estadísticas de almacenamiento
router.get('/stats', async (req, res) => {
  try {
    const stats = await CleanupService.getStorageStats();

    res.json({
      success: true,
      stats: stats,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('❌ Error obteniendo estadísticas de almacenamiento:', error.message);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// GET /api/cleanup/directories - Información detallada de directorios
router.get('/directories', (req, res) => {
  try {
    const directories = [
      path.join(__dirname, '../../temp'),
      path.join(__dirname, '../../uploads')
    ];

    const dirInfo = {};

    directories.forEach(dir => {
      const dirName = path.basename(dir);
      dirInfo[dirName] = {
        path: dir,
        exists: fs.existsSync(dir),
        writable: fs.existsSync(dir) ? 
          (() => {
            try {
              fs.accessSync(dir, fs.constants.W_OK);
              return true;
            } catch {
              return false;
            }
          })() : false,
        details: fs.existsSync(dir) ? getDirectoryDetails(dir) : null
      };
    });

    res.json({
      success: true,
      directories: dirInfo,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('❌ Error obteniendo información de directorios:', error.message);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// POST /api/cleanup/configure - Configurar servicio de limpieza
router.post('/configure', (req, res) => {
  try {
    const { 
      retention = {},
      maxSize = {},
      autoCleanup = {},
      directories = {} 
    } = req.body;

    const config = { retention, maxSize, autoCleanup, directories };
    
    CleanupService.configure(config);

    res.json({
      success: true,
      message: 'Configuración actualizada',
      config: config,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('❌ Error configurando cleanup:', error.message);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// GET /api/cleanup/history - Historial de limpiezas (simulado)
router.get('/history', (req, res) => {
  try {
    // Simulación de historial - en una implementación real
    // esto vendría de una base de datos
    const history = [
      {
        id: '1',
        type: 'auto',
        timestamp: new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString(),
        filesDeleted: 15,
        spaceFreed: 234567890,
        duration: 1234
      },
      {
        id: '2',
        type: 'manual',
        timestamp: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        filesDeleted: 45,
        spaceFreed: 567890123,
        duration: 2345,
        triggeredBy: 'admin'
      }
    ];

    res.json({
      success: true,
      history: history,
      total: history.length,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('❌ Error obteniendo historial de limpieza:', error.message);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Función auxiliar para obtener detalles de directorio
function getDirectoryDetails(dirPath) {
  try {
    let totalSize = 0;
    let fileCount = 0;
    let dirCount = 0;
    const fileTypes = {};

    const analyzeDir = (dir) => {
      const files = fs.readdirSync(dir, { withFileTypes: true });

      for (const file of files) {
        const fullPath = path.join(dir, file.name);
        
        if (file.isFile()) {
          const stats = fs.statSync(fullPath);
          totalSize += stats.size;
          fileCount++;
          
          const ext = path.extname(file.name).toLowerCase();
          fileTypes[ext] = (fileTypes[ext] || 0) + 1;
        } else if (file.isDirectory()) {
          dirCount++;
          analyzeDir(fullPath);
        }
      }
    };

    analyzeDir(dirPath);

    return {
      totalSize,
      fileCount,
      dirCount,
      fileTypes,
      sizeMB: Math.round(totalSize / 1024 / 1024 * 100) / 100
    };
  } catch (error) {
    return {
      error: error.message
    };
  }
}

export default router;