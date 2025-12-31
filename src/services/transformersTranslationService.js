import { pipeline, env } from '@huggingface/transformers';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configuración de entorno para Transformers.js
env.cacheDir = path.join(__dirname, '../../temp/models');
env.localModelPath = path.join(__dirname, '../../temp/models');
env.allowRemoteModels = true;

export class TransformersTranslationService {
  static models = {};
  static config = {
    defaultTimeout: 30000, // 30 segundos timeout
    maxRetries: 2,
    supportedLanguages: {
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
    }
  };

  // Mapeo de códigos de idioma para modelos específicos
  static languageCodes = {
    'eng_Latn': 'en',
    'spa_Latn': 'es', 
    'fra_Latn': 'fr',
    'deu_Latn': 'de',
    'ita_Latn': 'it',
    'por_Latn': 'pt',
    'rus_Cyrl': 'ru',
    'zho_Hans': 'zh',
    'jpn_Jpan': 'ja',
    'kor_Hang': 'ko',
    'ara_Arab': 'ar',
    'hin_Deva': 'hi'
  };

  // Obtener el modelo óptimo para el par de idiomas
  static getModelForLanguages(sourceLang, targetLang) {
    const sourceCode = this.languageCodes[sourceLang] || sourceLang;
    const targetCode = this.languageCodes[targetLang] || targetLang;

    // Modelos específicos por par de idiomas (más rápidos)
    const specificModels = {
      'en-es': 'Xenova/opus-mt-en-es',
      'es-en': 'Xenova/opus-mt-es-en',
      'en-fr': 'Xenova/opus-mt-en-fr',
      'fr-en': 'Xenova/opus-mt-fr-en',
      'en-de': 'Xenova/opus-mt-en-de',
      'de-en': 'Xenova/opus-mt-de-en',
      'en-it': 'Xenova/opus-mt-en-it',
      'en-ru': 'Xenova/opus-mt-en-ru',
      'en-pt': 'Xenova/opus-mt-en-pt',
      'en-zh': 'Xenova/opus-mt-en-zh',
      'en-ja': 'Xenova/opus-mt-en-ja',
      'en-ko': 'Xenova/opus-mt-en-ko',
      'es-fr': 'Xenova/opus-mt-es-fr',
      'es-de': 'Xenova/opus-mt-es-de'
    };

    const modelKey = `${sourceCode}-${targetCode}`;
    return specificModels[modelKey] || 'Xenova/nllb-200-distilled-600M';
  }

  // Obtener códigos de idioma para NLLB
  static getNLLBLanguageCode(lang) {
    const nllbCodes = {
      'en': 'eng_Latn',
      'es': 'spa_Latn',
      'fr': 'fra_Latn',
      'de': 'deu_Latn',
      'it': 'ita_Latn',
      'pt': 'por_Latn',
      'ru': 'rus_Cyrl',
      'zh': 'zho_Hans',
      'ja': 'jpn_Jpan',
      'ko': 'kor_Hang',
      'ar': 'ara_Arab',
      'hi': 'hin_Deva',
      'auto': 'eng_Latn' // Default para auto-detect
    };
    return nllbCodes[lang] || 'eng_Latn';
  }

  // Cargar pipeline de traducción con cache
  static async getTranslationPipeline(sourceLang, targetLang, progressCallback = null) {
    const model = this.getModelForLanguages(sourceLang, targetLang);
    const modelKey = `${model}-${sourceLang}-${targetLang}`;

    // Reutilizar pipeline ya cargado
    if (this.models[modelKey]) {
      return this.models[modelKey];
    }

    try {
      console.log(`📦 Cargando modelo de traducción: ${model}`);
      
      const pipelineInstance = await pipeline('translation', model, {
        progress_callback: progressCallback || ((progress) => {
          console.log(`⬇️ Descarga modelo: ${progress.status} (${Math.round(progress.progress || 0)}%)`);
        }),
        dtype: 'fp32' // Precisión para mejor calidad
      });

      this.models[modelKey] = pipelineInstance;
      console.log(`✅ Modelo ${model} cargado exitosamente`);
      return pipelineInstance;

    } catch (error) {
      console.error(`❌ Error cargando modelo ${model}:`, error.message);
      throw new Error(`No se pudo cargar el modelo de traducción: ${error.message}`);
    }
  }

  // Traducir texto usando Transformers.js
  static async translate(text, sourceLang = 'auto', targetLang = 'es') {
    try {
      // Validaciones básicas
      if (!text || text.trim().length === 0) {
        throw new Error('El texto para traducir no puede estar vacío');
      }

      if (!this.supportedLanguages[targetLang]) {
        throw new Error(`Idioma de destino no soportado: ${targetLang}`);
      }

      // Crear directorio de traducciones si no existe
      const translationsDir = path.join(__dirname, '../../temp/translations');
      if (!fs.existsSync(translationsDir)) {
        fs.mkdirSync(translationsDir, { recursive: true });
      }

      console.log(`🌍 Iniciando traducción: ${sourceLang} → ${targetLang}`);
      console.log(`📝 Texto original (${text.length} chars): ${text.substring(0, 100)}...`);

      // Obtener pipeline de traducción
      const translator = await this.getTranslationPipeline(sourceLang, targetLang);

      // Preparar parámetros de traducción
      let translateParams = {};
      
      const model = this.getModelForLanguages(sourceLang, targetLang);
      
      // Para NLLB necesitamos códigos específicos
      if (model.includes('nllb')) {
        translateParams = {
          src_lang: this.getNLLBLanguageCode(sourceLang),
          tgt_lang: this.getNLLBLanguageCode(targetLang)
        };
      }

      // Ejecutar traducción con timeout
      const translationPromise = translator(text, translateParams);
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Timeout en traducción')), this.config.defaultTimeout);
      });

      const result = await Promise.race([translationPromise, timeoutPromise]);

      // Extraer texto traducido
      let translatedText = '';
      if (Array.isArray(result) && result.length > 0) {
        translatedText = result[0].translation_text || '';
      } else if (result && result.translation_text) {
        translatedText = result.translation_text;
      } else if (result && typeof result === 'string') {
        translatedText = result;
      } else {
        throw new Error('Formato de respuesta de traducción inválido');
      }

      if (!translatedText || translatedText.trim().length === 0) {
        throw new Error('La traducción devolvió texto vacío');
      }

      console.log(`✅ Traducción exitosa: ${translatedText.substring(0, 100)}...`);

      // Guardar resultado en archivo
      const translationFile = path.join(
        translationsDir,
        `translation-${Date.now()}.json`
      );

      const translationData = {
        success: true,
        originalText: text,
        translatedText: translatedText,
        sourceLanguage: sourceLang,
        targetLanguage: targetLang,
        model: model,
        timestamp: new Date().toISOString(),
        processingTime: Date.now(),
        service: 'transformers.js',
        detectedLanguage: sourceLang === 'auto' ? 'en' : sourceLang // Whisper ya detectó el idioma
      };

      fs.writeFileSync(translationFile, JSON.stringify(translationData, null, 2));

      return {
        success: true,
        originalText: text,
        translatedText: translatedText,
        sourceLanguage: sourceLang,
        targetLanguage: targetLang,
        model: model,
        timestamp: translationData.timestamp,
        service: 'transformers.js'
      };

    } catch (error) {
      console.error('❌ Error en TransformersTranslationService:', error.message);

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
          service: 'transformers.js'
        };

        fs.writeFileSync(errorFile, JSON.stringify(errorData, null, 2));
      } catch (saveError) {
        console.warn('⚠️ No se pudo guardar el archivo de error:', saveError.message);
      }

      // Usar fallback si el error es de carga de modelo
      if (error.message.includes('No se pudo cargar el modelo')) {
        return await this.fallbackTranslation(text, sourceLang, targetLang);
      }

      return {
        success: false,
        error: error.message,
        originalText: text,
        sourceLanguage: sourceLang,
        targetLanguage: targetLang,
        service: 'transformers.js'
      };
    }
  }

  // Traducción de fallback simple
  static async fallbackTranslation(text, sourceLang, targetLang) {
    console.warn('⚠️ Usando fallback de traducción simple');
    
    const fallbackText = `[TRADUCCIÓN FALLBACK - Transformers.js no disponible] ${text}`;

    // Guardar fallback en archivo
    try {
      const translationsDir = path.join(__dirname, '../../temp/translations');
      const fallbackFile = path.join(translationsDir, `translation-fallback-${Date.now()}.json`);

      const fallbackData = {
        success: true,
        originalText: text,
        translatedText: fallbackText,
        sourceLanguage: sourceLang,
        targetLanguage: targetLang,
        fallback: true,
        message: 'Fallback de traducción simple - Transformers.js no disponible',
        timestamp: new Date().toISOString(),
        service: 'transformers.js-fallback'
      };

      fs.writeFileSync(fallbackFile, JSON.stringify(fallbackData, null, 2));
    } catch (saveError) {
      console.warn('⚠️ No se pudo guardar el archivo de fallback:', saveError.message);
    }

    return {
      success: true,
      originalText: text,
      translatedText: fallbackText,
      sourceLanguage: sourceLang,
      targetLanguage: targetLang,
      fallback: true,
      message: 'Fallback de traducción simple - Transformers.js no disponible',
      service: 'transformers.js-fallback'
    };
  }

  // Verificar disponibilidad del servicio
  static async checkServiceAvailability() {
    try {
      // Verificar si podemos importar Transformers.js
      const { pipeline } = await import('@huggingface/transformers');
      
      // Verificar si el directorio de cache es accesible
      const cacheDir = path.join(__dirname, '../../temp/models');
      if (!fs.existsSync(cacheDir)) {
        fs.mkdirSync(cacheDir, { recursive: true });
      }

      // Verificar espacio disponible (simple check)
      try {
        fs.accessSync(cacheDir, fs.constants.W_OK);
      } catch (error) {
        return {
          available: false,
          error: `Directorio de cache no accesible: ${error.message}`,
          cacheDir
        };
      }

      return {
        available: true,
        service: 'transformers.js',
        cacheDir,
        version: '3.8.1', // versión actual
        supportedLanguages: Object.keys(this.supportedLanguages),
        models: {
          specific: Object.keys({
            'en-es': 'Xenova/opus-mt-en-es',
            'es-en': 'Xenova/opus-mt-es-en',
            'en-fr': 'Xenova/opus-mt-en-fr',
            'fr-en': 'Xenova/opus-mt-fr-en'
          }),
          multilingual: 'Xenova/nllb-200-distilled-600M'
        }
      };

    } catch (error) {
      return {
        available: false,
        error: error.message,
        service: 'transformers.js'
      };
    }
  }

  // Limpiar modelos cacheados
  static clearModelCache() {
    this.models = {};
    console.log('🗑️ Cache de modelos limpiado');
  }

  // Obtener idiomas soportados
  static getSupportedLanguages() {
    return this.supportedLanguages;
  }

  // Configurar el servicio
  static configure(config) {
    this.config = { ...this.config, ...config };
    
    // Actualizar configuración de entorno si se proporciona
    if (config.cacheDir) {
      env.cacheDir = config.cacheDir;
    }
    if (config.localModelPath) {
      env.localModelPath = config.localModelPath;
    }
    if (config.allowRemoteModels !== undefined) {
      env.allowRemoteModels = config.allowRemoteModels;
    }
  }
}