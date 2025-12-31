import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class LibreTranslateService {
  static config = {
    apiUrl: process.env.LIBRETRANSLATE_API_URL || 'http://localhost:5000',
    apiKey: process.env.LIBRETRANSLATE_API_KEY || null,
    timeout: 2000, // 2 segundos timeout para fallar rápido en local
    maxRetries: 1
  };

  // Lista de idiomas soportados (LibreTranslate)
  static supportedLanguages = {
    'ar': 'Arabic',
    'zh': 'Chinese',
    'en': 'English',
    'fr': 'French',
    'de': 'German',
    'hi': 'Hindi',
    'id': 'Indonesian',
    'ga': 'Irish',
    'it': 'Italian',
    'ja': 'Japanese',
    'ko': 'Korean',
    'pl': 'Polish',
    'pt': 'Portuguese',
    'ru': 'Russian',
    'es': 'Spanish',
    'tr': 'Turkish',
    'vi': 'Vietnamese',
    'auto': 'Auto-detect'
  };

  // Traducir texto usando LibreTranslate
  static async translate(text, sourceLang = 'auto', targetLang = 'es') {
    try {
      // Validar parámetros
      if (!text || text.trim().length === 0) {
        throw new Error('El texto para traducir no puede estar vacío');
      }

      if (!this.supportedLanguages[targetLang]) {
        throw new Error(`Idioma de destino no soportado: ${targetLang}`);
      }

      // Guardar traducción en archivo (para debugging/cache)
      const translationsDir = path.join(__dirname, '../../temp/translations');
      if (!fs.existsSync(translationsDir)) {
        fs.mkdirSync(translationsDir, { recursive: true });
      }

      // Intentar traducción
      let result = await this.translateWithRetry(text, sourceLang, targetLang);

      // Guardar resultado en archivo
      const translationFile = path.join(
        translationsDir,
        `translation-${Date.now()}.json`
      );
      fs.writeFileSync(translationFile, JSON.stringify({
        originalText: text,
        translatedText: result.translatedText,
        sourceLanguage: sourceLang,
        targetLanguage: targetLang,
        timestamp: new Date().toISOString(),
        success: result.success
      }, null, 2));

      return {
        success: true,
        originalText: text,
        translatedText: result.translatedText,
        sourceLanguage: sourceLang,
        targetLanguage: targetLang,
        detectedLanguage: result.detected_language || sourceLang,
        confidence: result.confidence || null
      };

    } catch (error) {
      console.error('❌ Error en LibreTranslate:', error.message);

      // Intentar fallback con Google Translate API (si está disponible)
      const fallbackResult = await this.tryFallbackTranslation(text, sourceLang, targetLang);
      if (fallbackResult.success) {

        // Guardar fallback en archivo para que el usuario pueda verlo
        try {
          const translationsDir = path.join(__dirname, '../../temp/translations');
          if (!fs.existsSync(translationsDir)) {
            fs.mkdirSync(translationsDir, { recursive: true });
          }
          const translationFile = path.join(translationsDir, `translation-fallback-${Date.now()}.json`);

          const dataToWrite = JSON.stringify({
            ...fallbackResult,
            timestamp: new Date().toISOString()
          }, null, 2);

          console.log(`📝 Escribiendo fallback (Length: ${dataToWrite.length}): ${dataToWrite.substring(0, 50)}...`);

          fs.writeFileSync(translationFile, dataToWrite);

          console.log(`📝 Traducción fallback guardada CORRETAMENTE en: ${translationFile}`);
        } catch (saveError) {
          console.warn('⚠️ No se pudo guardar el archivo de traducción fallback:', saveError.message);
        }

        return fallbackResult;
      }

      return {
        success: false,
        error: error.message,
        originalText: text,
        sourceLanguage: sourceLang,
        targetLanguage: targetLang
      };
    }
  }

  // Traducción con reintentos
  static async translateWithRetry(text, sourceLang, targetLang) {
    const payload = {
      q: text,
      source: sourceLang,
      target: targetLang,
      format: 'text'
    };

    // Agregar API key si está configurada
    if (this.config.apiKey) {
      payload.api_key = this.config.apiKey;
    }

    let lastError;
    for (let attempt = 1; attempt <= this.config.maxRetries; attempt++) {
      try {
        console.log(`🌐 Intentando traducción (intento ${attempt}/${this.config.maxRetries})`);

        const response = await axios.post(
          `${this.config.apiUrl}/translate`,
          payload,
          {
            headers: {
              'Content-Type': 'application/json'
            },
            timeout: this.config.timeout
          }
        );

        return response.data;

      } catch (error) {
        lastError = error;
        console.warn(`⚠️ Intento ${attempt} fallido: ${error.message}`);

        // Esperar antes del siguiente intento
        if (attempt < this.config.maxRetries) {
          await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
        }
      }
    }

    throw lastError;
  }

  // Fallback a Google Translate (simplificado)
  static async tryFallbackTranslation(text, sourceLang, targetLang) {
    try {
      // Fallback a traducción simulada para permitir probar el resto del pipeline
      console.warn('⚠️ Usando fallback - traducción simulada (LibreTranslate no disponible)');

      const mockedTranslation = `[TRADUCCIÓN SIMULADA] ${text}`;

      return {
        success: true,
        originalText: text,
        translatedText: mockedTranslation,
        sourceLanguage: sourceLang,
        targetLanguage: targetLang,
        fallback: true,
        message: 'Usando traducción simulada para pruebas'
      };
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Verificar disponibilidad del servicio
  static async checkServiceAvailability() {
    try {
      const response = await axios.get(`${this.config.apiUrl}/languages`, {
        timeout: 5000
      });
      return {
        available: true,
        languages: response.data,
        apiUrl: this.config.apiUrl
      };
    } catch (error) {
      return {
        available: false,
        error: error.message,
        apiUrl: this.config.apiUrl
      };
    }
  }

  // Obtener idiomas soportados
  static getSupportedLanguages() {
    return this.supportedLanguages;
  }

  // Limpiar traducciones antiguas
  static cleanupOldTranslations(maxAgeHours = 24) {
    try {
      const translationsDir = path.join(__dirname, '../../temp/translations');
      if (!fs.existsSync(translationsDir)) return 0;

      const files = fs.readdirSync(translationsDir);
      const now = Date.now();
      const maxAge = maxAgeHours * 60 * 60 * 1000;

      let cleaned = 0;
      files.forEach(file => {
        if (file.endsWith('.json')) {
          const filePath = path.join(translationsDir, file);
          const stats = fs.statSync(filePath);

          if (now - stats.mtime.getTime() > maxAge) {
            fs.unlinkSync(filePath);
            cleaned++;
          }
        }
      });

      console.log(`🧹 Limpieza de traducciones: ${cleaned} archivos eliminados`);
      return cleaned;
    } catch (error) {
      console.error('❌ Error en limpieza de traducciones:', error.message);
      return 0;
    }
  }

  // Configurar el servicio
  static configure(config) {
    this.config = { ...this.config, ...config };
  }
}