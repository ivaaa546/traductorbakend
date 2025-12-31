import { WhisperCppService } from './whisperCppService.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class WhisperService {
  static async transcribeAudio(audioPath, options = {}) {
    try {
      const {
        language = 'auto',
        modelName = 'base',
        temperature = 0
      } = options;

      console.log(`🔊 Iniciando transcripción con whisper.cpp: ${audioPath}`);

      // Usar whisper.cpp local
      const result = await WhisperCppService.transcribeAudio(audioPath, {
        language: language,
        modelName: modelName,
        temperature: temperature,
        threads: 4
      });

      if (result.success) {
        console.log(`✅ Transcripción completada: ${result.text.substring(0, 100)}...`);
        return result;
      } else {
        throw new Error(result.error);
      }

    } catch (error) {
      console.error('❌ Error en WhisperService:', error.message);

      // Fallback a transcripción local si whisper.cpp no está disponible
      if (error.message.includes('no encontrado') || error.message.includes('not found')) {
        return this.getFallbackTranscription(audioPath, options);
      }

      return {
        success: false,
        error: error.message,
        audioPath: audioPath
      };
    }
  }

  // Transcripción fallback (simulada)
  static async getFallbackTranscription(audioPath, options = {}) {
    console.log('⚠️ Usando transcripción fallback (simulada)');

    try {
      const audioFileName = path.basename(audioPath, path.extname(audioPath));
      const outputDir = path.join(__dirname, '../../temp/transcripts');
      const outputPath = path.join(outputDir, `${audioFileName}.json`);

      // Simular transcripción básica basada en el nombre del archivo
      const mockText = `Esta es una transcripción simulada del archivo ${audioFileName}. El servicio de transcripción real con whisper.cpp no está disponible temporalmente.

Hola, bienvenido a este video de prueba. Hoy vamos a demostrar cómo funciona nuestro sistema de traducción automática. Esta es una transcripción de ejemplo que incluye varios párrafos para mostrar el funcionamiento completo del sistema.

El proceso incluye extracción de audio, transcripción con Whisper, traducción a otros idiomas y generación de doblaje con texto a voz. Este texto simulado representa lo que sería una transcripción real de un video educativo.`;

      const resultData = {
        success: true,
        text: mockText,
        audioPath: audioPath,
        language: options.language || 'es',
        model: 'fallback',
        processingTime: new Date().toISOString(),
        outputPath: outputPath,
        fallback: true,
        message: 'Usando transcripción simulada - verifica la instalación de whisper.cpp'
      };

      fs.writeFileSync(outputPath, JSON.stringify(resultData, null, 2));

      return resultData;

    } catch (error) {
      return {
        success: false,
        error: error.message,
        fallback: true
      };
    }
  }

  // Método para verificar disponibilidad
  static async checkApiAvailability() {
    try {
      // Verificar disponibilidad de whisper.cpp
      const whisperResult = await WhisperCppService.checkAvailability();

      if (whisperResult.available) {
        return {
          available: true,
          method: 'whisper.cpp',
          hasWhisper: true,
          ...whisperResult
        };
      } else {
        return {
          available: false,
          method: 'whisper.cpp',
          reason: whisperResult.reason || 'whisper.cpp no disponible',
          suggestion: 'Verifica la instalación de whisper.cpp y el modelo base',
          ...whisperResult
        };
      }

    } catch (error) {
      return {
        available: false,
        error: error.message
      };
    }
  }

  // Método para obtener información de audio antes de transcribir
  static getAudioInfo(audioPath) {
    return WhisperCppService.getAudioInfo(audioPath);
  }

  // Método para limpiar archivos de transcripción antiguos
  static cleanupOldTranscripts(maxAgeHours = 24) {
    return WhisperCppService.cleanupOldTranscripts(maxAgeHours);
  }

  // Método para obtener información de rendimiento
  static getPerformanceInfo() {
    return WhisperCppService.getPerformanceInfo();
  }
}