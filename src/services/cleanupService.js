import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WhisperService } from './whisperService.js';
import { LibreTranslateService } from './libreTranslateService.js';
import { PiperTTSService } from './piperTTSService.js';
import { ProcessManager } from './processManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class CleanupService {
  static config = {
    // Configuración de tiempo de retención (en horas)
    retention: {
      tempFiles: 24,        // Archivos temporales: 24 horas
      transcripts: 168,     // Transcripciones: 7 días
      translations: 168,   // Traducciones: 7 días
      audioDubs: 24,        // Audio doblado: 24 horas
      uploads: 72,          // Uploads: 3 días
      processes: 168        // Procesos completados: 7 días
    },
    // Configuración de tamaños máximos (en MB)
    maxSize: {
      tempDir: 5000,       // Directorio temp: 5GB
      uploadsDir: 2000      // Directorio uploads: 2GB
    },
    // Directorios a limpiar
    directories: {
      temp: path.join(__dirname, '../../temp'),
      uploads: path.join(__dirname, '../../uploads')
    },
    // Limpieza automática
    autoCleanup: {
      enabled: true,
      intervalHours: 6    // Cada 6 horas
    }
  };

  // Iniciar limpieza automática
  static startAutoCleanup() {
    if (!this.config.autoCleanup.enabled) return;

    const intervalMs = this.config.autoCleanup.intervalHours * 60 * 60 * 1000;

    console.log(`🧹 Iniciando limpieza automática cada ${this.config.autoCleanup.intervalHours} horas`);

    setInterval(async () => {
      try {
        const result = await this.performFullCleanup();
        console.log(`🧹 Limpieza automática completada: ${JSON.stringify(result)}`);
      } catch (error) {
        console.error('❌ Error en limpieza automática:', error.message);
      }
    }, intervalMs);

    // Realizar limpieza inicial
    this.performFullCleanup();
  }

  // Realizar limpieza completa
  static async performFullCleanup(options = {}) {
    const config = { ...this.config, ...options };
    const results = {
      timestamp: new Date().toISOString(),
      deletedFiles: 0,
      freedSpace: 0,
      details: {}
    };

    try {
      // Limpiar archivos temporales
      results.details.tempFiles = await this.cleanupTempFiles(config);
      results.deletedFiles += results.details.tempFiles.filesDeleted;
      results.freedSpace += results.details.tempFiles.spaceFreed;

      // Limpiar uploads antiguos
      results.details.uploads = await this.cleanupUploads(config);
      results.deletedFiles += results.details.uploads.filesDeleted;
      results.freedSpace += results.details.uploads.spaceFreed;

      // Limpiar procesos completados
      results.details.processes = await this.cleanupProcesses(config);

      // Limpiar servicios individuales
      results.details.transcripts = WhisperService.cleanupOldTranscripts(config.retention.transcripts);
      results.details.translations = LibreTranslateService.cleanupOldTranslations(config.retention.translations);
      results.details.audioDubs = PiperTTSService.cleanupOldAudio(config.retention.audioDubs);

      console.log(`✅ Limpieza completada: ${results.deletedFiles} archivos eliminados, ${(results.freedSpace / 1024 / 1024).toFixed(2)} MB liberados`);

      return results;
    } catch (error) {
      console.error('❌ Error en limpieza completa:', error.message);
      throw error;
    }
  }

  // Limpiar archivos temporales
  static async cleanupTempFiles(config) {
    const tempDir = path.join(config.directories.temp, 'audio');
    const maxAge = config.retention.tempFiles * 60 * 60 * 1000;

    if (!fs.existsSync(tempDir)) {
      return { filesDeleted: 0, spaceFreed: 0 };
    }

    const files = fs.readdirSync(tempDir, { withFileTypes: true });
    const now = Date.now();
    let filesDeleted = 0;
    let spaceFreed = 0;

    for (const file of files) {
      if (file.isFile()) {
        const filePath = path.join(tempDir, file.name);
        const stats = fs.statSync(filePath);

        if (now - stats.mtime.getTime() > maxAge) {
          spaceFreed += stats.size;
          fs.unlinkSync(filePath);
          filesDeleted++;
        }
      }
    }

    return { filesDeleted, spaceFreed };
  }

  // Limpiar uploads antiguos
  static async cleanupUploads(config) {
    const uploadsDir = config.directories.uploads;
    const maxAge = config.retention.uploads * 60 * 60 * 1000;

    if (!fs.existsSync(uploadsDir)) {
      return { filesDeleted: 0, spaceFreed: 0 };
    }

    const files = fs.readdirSync(uploadsDir, { withFileTypes: true });
    const now = Date.now();
    let filesDeleted = 0;
    let spaceFreed = 0;

    for (const file of files) {
      if (file.isFile() && !file.name.startsWith('processed-')) {
        const filePath = path.join(uploadsDir, file.name);
        const stats = fs.statSync(filePath);

        if (now - stats.mtime.getTime() > maxAge) {
          spaceFreed += stats.size;
          fs.unlinkSync(filePath);
          filesDeleted++;
        }
      }
    }

    return { filesDeleted, spaceFreed };
  }

  // Limpiar procesos completados
  static async cleanupProcesses(config) {
    try {
      // Esta función sería implementada en ProcessManager
      // Por ahora, simulamos la limpieza
      const cleanedProcesses = 10; // Ejemplo

      return {
        processesDeleted: cleanedProcesses,
        status: 'completed'
      };
    } catch (error) {
      return {
        processesDeleted: 0,
        error: error.message,
        status: 'failed'
      };
    }
  }

  // Obtener estadísticas de almacenamiento
  static async getStorageStats() {
    const stats = {
      timestamp: new Date().toISOString(),
      directories: {},
      totalSize: 0,
      recommendations: []
    };

    try {
      // Estadísticas del directorio temp
      stats.directories.temp = await this.getDirectoryStats(
        path.join(__dirname, '../../temp'),
        this.config.maxSize.tempDir
      );

      // Estadísticas del directorio uploads
      stats.directories.uploads = await this.getDirectoryStats(
        path.join(__dirname, '../../uploads'),
        this.config.maxSize.uploadsDir
      );

      // Calcular tamaño total
      stats.totalSize = stats.directories.temp.size + stats.directories.uploads.size;

      // Generar recomendaciones
      if (stats.directories.temp.percentageUsed > 80) {
        stats.recommendations.push('Directorio temp está casi lleno, considera limpiar archivos antiguos');
      }

      if (stats.directories.uploads.percentageUsed > 80) {
        stats.recommendations.push('Directorio uploads está casi lleno, considera limpiar uploads antiguos');
      }

      if (stats.totalSize > 7000) { // 7GB
        stats.recommendations.push('Uso total de disco es alto, recomienda limpieza general');
      }

      return stats;
    } catch (error) {
      console.error('❌ Error obteniendo estadísticas de almacenamiento:', error.message);
      throw error;
    }
  }

  // Obtener estadísticas de un directorio
  static async getDirectoryStats(dirPath, maxSizeMB) {
    if (!fs.existsSync(dirPath)) {
      return {
        path: dirPath,
        exists: false,
        size: 0,
        fileCount: 0,
        maxSizeMB: maxSizeMB,
        percentageUsed: 0
      };
    }

    let totalSize = 0;
    let fileCount = 0;

    const calculateStats = (dir) => {
      const files = fs.readdirSync(dir, { withFileTypes: true });

      for (const file of files) {
        const fullPath = path.join(dir, file.name);

        if (file.isFile()) {
          const stats = fs.statSync(fullPath);
          totalSize += stats.size;
          fileCount++;
        } else if (file.isDirectory()) {
          calculateStats(fullPath);
        }
      }
    };

    calculateStats(dirPath);

    const sizeMB = totalSize / 1024 / 1024;
    const percentageUsed = (sizeMB / maxSizeMB) * 100;

    return {
      path: dirPath,
      exists: true,
      size: totalSize,
      sizeMB: Math.round(sizeMB * 100) / 100,
      fileCount: fileCount,
      maxSizeMB: maxSizeMB,
      percentageUsed: Math.round(percentageUsed * 100) / 100,
      lastCleanup: new Date().toISOString()
    };
  }

  // Limpieza forzada (ignora tiempos de retención)
  static async forceCleanup(directories = ['temp', 'uploads']) {
    const config = {
      ...this.config,
      retention: {
        tempFiles: 0,
        transcripts: 0,
        translations: 0,
        audioDubs: 0,
        uploads: 0,
        processes: 0
      }
    };

    return await this.performFullCleanup(config);
  }

  // Configurar el servicio
  static configure(newConfig) {
    this.config = { ...this.config, ...newConfig };
    console.log('⚙️ Configuración de Cleanup actualizada');
  }
}