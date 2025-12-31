import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class HybridTranslationService {
  static config = {
    // Google Translate API (gratuito con límites)
    googleTranslateApi: {
      enabled: true,
      baseUrl: 'https://translate.googleapis.com/translate_a/single',
      maxRetries: 2,
      timeout: 10000
    },
    // Configuración general
    fallback: {
      enabled: true,
      message: '[TRADUCCIÓN HÍBRIDA - Servicios no disponibles] '
    }
  };

  static supportedLanguages = {
    'en': 'English',
    'es': 'Spanish',
    'fr': 'French',
    'de': 'German',
    'it': 'Italian',
    'pt': 'Portuguese',
    'ru': 'Russian',
    'zh': 'Chinese',
    'ja': 'Japanese',
    'ko': 'Korean',
    'ar': 'Arabic',
    'hi': 'Hindi',
    'auto': 'Auto-detect'
  };

  // Traducir usando Google Translate API (no oficial pero funcional)
  static async translateWithGoogle(text, sourceLang, targetLang) {
    // Si el idioma origen es igual al destino, forzar auto-detección
    // Esto corrige casos donde el usuario selecciona "Español" como origen para un video en Inglés
    if (sourceLang === targetLang) {
      console.log(`⚠️ Idioma origen igual al destino (${sourceLang}). Forzando 'auto' para detectar idioma real.`);
      sourceLang = 'auto';
    }

    try {
      const params = {
        client: 'gtx',
        sl: sourceLang,
        tl: targetLang,
        dt: 't',
        q: text
      };

      const response = await axios.get(this.config.googleTranslateApi.baseUrl, {
        params,
        timeout: this.config.googleTranslateApi.timeout,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });

      if (response.data && response.data[0]) {
        // Google Translate devuelve: [[[traduccion], idioma_original, confianza], ...]
        let translatedText = '';

        console.log(`🔍 [GOOGLE DEBUG] Respuesta cruda:`, JSON.stringify(response.data, null, 2));

        if (Array.isArray(response.data[0])) {
          // Extraer todas las traducciones y concatenarlas
          // La estructura es: [[[trad1, orig1], [trad2, orig2], ...]]
          const translations = response.data[0].map(item => item[0]).filter(text => text && typeof text === 'string');
          translatedText = translations.join('');
        }

        console.log(`🔍 [GOOGLE DEBUG] Segmentos encontrados:`, response.data[0].length);
        console.log(`🔍 [GOOGLE DEBUG] Traducciones extraídas:`, response.data[0].map((item, i) => ({ segment: i + 1, translation: item[0] })));
        console.log(`🔍 [GOOGLE DEBUG] Array de traducciones:`, response.data[0].map(item => item[0]));
        console.log(`🔍 [GOOGLE DEBUG] Texto final (${translatedText.length} chars):`, translatedText.substring(0, 200));

        if (translatedText && translatedText.trim().length > 0) {
          return {
            success: true,
            translatedText: translatedText.trim(),
            sourceLanguage: sourceLang,
            targetLanguage: targetLang,
            service: 'google-translate',
            confidence: 0.95,
            debug: {
              response: response.data,
              finalLength: translatedText.length
            }
          };
        }
      }

      throw new Error('Formato de respuesta inválido');

    } catch (error) {
      console.warn('⚠️ Error en Google Translate:', error.message);
      return {
        success: false,
        error: error.message,
        service: 'google-translate'
      };
    }
  }

  // Traducción fallback simple
  static async translateFallback(text, sourceLang, targetLang) {
    console.warn('⚠️ Usando fallback de traducción simple');

    const fallbackText = `${this.config.fallback.message}${text}`;

    return {
      success: true,
      originalText: text,
      translatedText: fallbackText,
      sourceLanguage: sourceLang,
      targetLanguage: targetLang,
      fallback: true,
      message: 'Fallback de traducción simple',
      service: 'hybrid-fallback'
    };
  }

  // Método principal de traducción
  static async translate(text, sourceLang = 'auto', targetLang = 'es') {
    try {
      // Validaciones
      if (!text || text.trim().length === 0) {
        throw new Error('El texto para traducir no puede estar vacío');
      }

      if (!this.supportedLanguages[targetLang]) {
        throw new Error(`Idioma de destino no soportado: ${targetLang}`);
      }

      // Crear directorio de traducciones
      const translationsDir = path.join(__dirname, '../../temp/translations');
      if (!fs.existsSync(translationsDir)) {
        fs.mkdirSync(translationsDir, { recursive: true });
      }

      console.log(`🌍 Iniciando traducción híbrida: ${sourceLang} → ${targetLang}`);
      console.log(`📝 Texto original (${text.length} chars): ${text.substring(0, 100)}...`);

      let translationResult = null;

      // Intentar con Google Translate primero
      if (this.config.googleTranslateApi.enabled) {
        console.log('🔄 Intentando traducción con Google Translate...');
        translationResult = await this.translateWithGoogle(text, sourceLang, targetLang);
      }

      // Si Google Translate falla, usar fallback
      if (!translationResult || !translationResult.success) {
        console.log('⚠️ Google Translate falló, usando fallback...');
        translationResult = await this.translateFallback(text, sourceLang, targetLang);
      }

      // Guardar resultado en archivo
      const translationFile = path.join(
        translationsDir,
        `translation-${Date.now()}.json`
      );

      const translationData = {
        ...translationResult,
        originalText: text,
        timestamp: new Date().toISOString(),
        processingTime: Date.now()
      };

      fs.writeFileSync(translationFile, JSON.stringify(translationData, null, 2));

      console.log(`✅ Traducción híbrida completada: ${translationResult.translatedText.substring(0, 100)}...`);

      return translationResult;

    } catch (error) {
      console.error('❌ Error en HybridTranslationService:', error.message);

      // Guardar error para debugging
      try {
        const translationsDir = path.join(__dirname, '../../temp/translations');
        const errorFile = path.join(translationsDir, `translation-error-${Date.now()}.json`);

        const errorData = {
          success: false,
          error: error.message,
          originalText: text,
          sourceLanguage: sourceLang,
          targetLanguage: targetLang,
          timestamp: new Date().toISOString(),
          service: 'hybrid'
        };

        fs.writeFileSync(errorFile, JSON.stringify(errorData, null, 2));
      } catch (saveError) {
        console.warn('⚠️ No se pudo guardar el archivo de error:', saveError.message);
      }

      return {
        success: false,
        error: error.message,
        originalText: text,
        sourceLanguage: sourceLang,
        targetLanguage: targetLang,
        service: 'hybrid'
      };
    }
  }

  // Verificar disponibilidad del servicio
  static async checkServiceAvailability() {
    try {
      // Verificar si podemos hacer una petición HTTP (test simple)
      const testResponse = await axios.get('https://httpbin.org/get', {
        timeout: 5000
      });

      return {
        available: testResponse.status === 200,
        service: 'hybrid-translation',
        methods: ['google-translate', 'fallback'],
        googleTranslateAvailable: true,
        fallbackAvailable: true,
        supportedLanguages: Object.keys(this.supportedLanguages)
      };

    } catch (error) {
      // Si no hay internet, el fallback siempre está disponible
      return {
        available: true,
        service: 'hybrid-translation',
        methods: ['fallback'],
        googleTranslateAvailable: false,
        fallbackAvailable: true,
        supportedLanguages: Object.keys(this.supportedLanguages),
        note: 'Internet no disponible, solo funciona fallback'
      };
    }
  }

  // Obtener idiomas soportados
  static getSupportedLanguages() {
    return this.supportedLanguages;
  }

  // Configurar el servicio
  static configure(config) {
    this.config = { ...this.config, ...config };
  }
}