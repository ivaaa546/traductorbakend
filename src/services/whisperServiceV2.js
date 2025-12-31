import { WhisperCppServiceSimple } from './whisperCppServiceSimple.js';

export class WhisperService {
  static async transcribeAudio(audioPath, options = {}) {
    // Usar el wrapper corregido
    return WhisperCppServiceSimple.transcribeAudio(audioPath, options);
  }

  // Método para verificar disponibilidad
  static async checkApiAvailability() {
    return WhisperCppServiceSimple.checkAvailability();
  }

  // Método para obtener información del audio
  static getAudioInfo(audioPath) {
    return WhisperCppServiceSimple.getAudioInfo(audioPath);
  }

  // Método para limpiar transcripciones antiguas
  static cleanupOldTranscripts(maxAgeHours = 24) {
    return WhisperCppServiceSimple.cleanupOldTranscripts(maxAgeHours);
  }

  // Método para obtener información de rendimiento
  static getPerformanceInfo() {
    return WhisperCppServiceSimple.getPerformanceInfo();
  }
}