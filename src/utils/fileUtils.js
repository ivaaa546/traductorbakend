import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class FileService {
  // Limpiar archivos temporales
  static async cleanupTempFiles() {
    const tempDir = path.join(__dirname, '../../temp');
    if (await fs.pathExists(tempDir)) {
      await fs.emptyDir(tempDir);
    }
  }

  // Crear directorios temporales si no existen
  static async ensureTempDirs() {
    const dirs = ['audio', 'transcripts', 'translations', 'dubs'];
    const tempDir = path.join(__dirname, '../../temp');
    
    for (const dir of dirs) {
      await fs.ensureDir(path.join(tempDir, dir));
    }
  }

  // Eliminar archivo específico
  static async deleteFile(filePath) {
    try {
      if (await fs.pathExists(filePath)) {
        await fs.remove(filePath);
      }
    } catch (error) {
      console.error(`Error eliminando archivo ${filePath}:`, error);
    }
  }

  // Verificar si existe un archivo
  static async fileExists(filePath) {
    return await fs.pathExists(filePath);
  }
}