import { ProcessManager } from '../services/processManager.js';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Instancia única del gestor de procesos
const processManager = new ProcessManager();

// Controlador principal para el proceso de traducción de videos
export const processVideo = async (req, res) => {
  try {
    // Extraer datos de form-data o body JSON
    let filename, targetLanguage = 'es', sourceLanguage = 'auto', enableTranslation = true, enableDubbing = true, gender = null;

    if (req.body && typeof req.body === 'object') {
      // Caso: JSON body
      filename = req.body.filename;
      targetLanguage = req.body.targetLanguage || 'es';
      sourceLanguage = req.body.sourceLanguage || 'auto';
      enableTranslation = req.body.enableTranslation !== false;
      enableDubbing = req.body.enableDubbing !== false;
      gender = req.body.gender || null; // 'male', 'female', o null para auto-detección
    } else if (req.fields && typeof req.fields === 'object') {
      // Caso: form-data
      filename = req.fields.filename ? req.fields.filename[0] : null;
      targetLanguage = req.fields.targetLanguage ? req.fields.targetLanguage[0] : 'es';
      sourceLanguage = req.fields.sourceLanguage ? req.fields.sourceLanguage[0] : 'auto';
      enableTranslation = req.fields.enableTranslation ? req.fields.enableTranslation[0] !== 'false' : true;
      enableDubbing = req.fields.enableDubbing ? req.fields.enableDubbing[0] !== 'false' : true;
      gender = req.fields.gender ? req.fields.gender[0] : null;
    }

    console.log('📋 [DATOS RECIBIDOS]');
    console.log(`  📹 filename: ${filename}`);
    console.log(`  🌍 targetLanguage: ${targetLanguage}`);
    console.log(`  🌐 sourceLanguage: ${sourceLanguage}`);
    console.log(`  ⚙️ enableTranslation: ${enableTranslation}`);
    console.log(`  🎙️ enableDubbing: ${enableDubbing}`);
    if (gender) console.log(`  👤 gender: ${gender}`);

    if (!filename) {
      return res.status(400).json({ error: 'Se requiere el nombre del archivo' });
    }

    // Construir ruta completa del video
    const videoPath = path.join(__dirname, '../../uploads', filename);

    // Verificar que el archivo existe
    if (!fs.existsSync(videoPath)) {
      return res.status(404).json({ error: 'El archivo de video no existe' });
    }

    // Iniciar el proceso
    const processInfo = await processManager.startProcess(videoPath, {
      targetLanguage,
      sourceLanguage,
      enableTranslation,
      enableDubbing,
      gender // Pasar género manual si se especifica
    });

    res.json({
      message: 'Proceso de traducción iniciado',
      processId: processInfo.id,
      status: processInfo.status
    });

  } catch (error) {
    console.error('Error en processVideo:', error);
    res.status(500).json({
      error: 'Error al iniciar el proceso',
      details: error.message
    });
  }
};

// Subida de archivos
export const uploadVideo = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No se subió ningún archivo' });
    }

    res.json({
      message: 'Video subido exitosamente',
      filename: req.file.filename,
      path: req.file.path
    });
  } catch (error) {
    console.error('Error en uploadVideo:', error);
    res.status(500).json({
      error: 'Error al subir el video',
      details: error.message
    });
  }
};

// Descarga del video procesado
export const downloadVideo = async (req, res) => {
  try {
    const { filename } = req.params;
    const filePath = path.resolve('uploads', filename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Archivo no encontrado' });
    }

    res.download(filePath);
  } catch (error) {
    console.error('Error en downloadVideo:', error);
    res.status(500).json({
      error: 'Error al descargar el video',
      details: error.message
    });
  }
};

// Estado del proceso
export const getProcessStatus = async (req, res) => {
  try {
    const { processId } = req.params;
    const process = processManager.getProcess(processId);

    if (!process) {
      return res.status(404).json({ error: 'Proceso no encontrado' });
    }

    res.json(process);
  } catch (error) {
    console.error('Error en getProcessStatus:', error);
    res.status(500).json({
      error: 'Error al obtener estado',
      details: error.message
    });
  }
};

// Obtener todos los procesos (opcional, para debugging)
export const getAllProcesses = async (req, res) => {
  try {
    const processes = processManager.getAllProcesses();
    res.json(processes);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};