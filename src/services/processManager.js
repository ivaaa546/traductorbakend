import { WhisperService } from './whisperService.js';
import { LibreTranslateService } from './libreTranslateService.js';
// Importación dinámica para evitar errores de ONNX al iniciar el servidor
// import { TransformersTranslationService } from './transformersTranslationService.js';
import { HybridTranslationService } from './hybridTranslationService.js';
import { PiperTTSService } from './piperTTSService.js';
import { EdgeTTSService } from './edgeTTSService.js';
import { VideoService } from './videoService.js';
import { GenderDetectionService } from './genderDetectionService.js';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class ProcessManager {
  constructor() {
    this.processes = new Map();
  }

  // Iniciar nuevo proceso de video
  async startProcess(videoPath, options = {}) {
    const {
      targetLanguage = 'es',
      sourceLanguage = 'auto',
      modelName = 'base',
      enableTranslation = true,
      enableDubbing = true
    } = options;

    const processId = uuidv4();

    const processInfo = {
      id: processId,
      videoPath: videoPath,
      status: 'initializing',
      progress: 0,
      startTime: new Date(),
      steps: {
        extraction: { status: 'pending', progress: 0 },
        transcription: { status: 'pending', progress: 0 },
        translation: { status: 'pending', progress: 0 },
        dubbing: { status: 'pending', progress: 0 },
        merging: { status: 'pending', progress: 0 }
      },
      result: null,
      error: null
    };

    this.processes.set(processId, processInfo);

    // Ejecutar proceso asíncrono
    this.executeProcess(processId, options);

    return processInfo;
  }

  // Helper para logging persistente
  log(message, type = 'info') {
    const timestamp = new Date().toISOString();
    const logMessage = `[${timestamp}] [${type.toUpperCase()}] ${message}`;

    // 1. Mostrar en consola
    if (type === 'error') console.error(logMessage);
    else if (type === 'warn') console.warn(logMessage);
    else console.log(logMessage);

    // 2. Guardar en archivo (append)
    try {
      const logsDir = path.resolve(__dirname, '../../logs');
      if (!fs.existsSync(logsDir)) {
        fs.mkdirSync(logsDir, { recursive: true });
      }
      fs.appendFileSync(path.join(logsDir, 'process.log'), logMessage + '\n');
    } catch (e) {
      console.error('Error escribiendo log:', e);
    }
  }

  // Ejecutar el proceso completo
  async executeProcess(processId, options) {
    const process = this.processes.get(processId);
    if (!process) {
      throw new Error(`Proceso ${processId} no encontrado`);
    }

    try {
      process.status = 'processing';
      process.progress = 5;
      this.processes.set(processId, process);

      // Directorios temporales
      const tempDir = path.resolve(__dirname, '../../temp');
      const videoName = path.basename(process.videoPath, path.extname(process.videoPath));

      // Variable para almacenar duración del audio original (para sincronización)
      let originalAudioDuration = 0;

      // Paso 1: Extraer audio
      process.steps.extraction.status = 'processing';
      this.log(`📹 Paso 1: Extraer audio de ${videoName}`);

      const audioPath = path.join(tempDir, 'audio', `${processId}-${videoName}.wav`);
      await VideoService.extractAudio(process.videoPath, audioPath);

      // Obtener duración del audio original para sincronización
      originalAudioDuration = await VideoService.getAudioDuration(audioPath);
      this.log(`📏 Duración del audio original: ${originalAudioDuration.toFixed(2)}s`);

      process.steps.extraction.status = 'completed';
      process.progress = 25;
      this.log(`✅ Paso 1 completado: Audio extraído en ${audioPath}`);

      // Paso 2: Transcribir con Whisper
      process.steps.transcription.status = 'processing';
      process.progress = 30;
      this.log(`🔊 Paso 2: Transcribiendo con Whisper...`);

      const transcriptionResult = await WhisperService.transcribeAudio(audioPath, {
        language: options.sourceLanguage || 'auto',
        modelName: options.modelName || 'base'
      });

      if (!transcriptionResult.success) {
        throw new Error(`Transcripción fallida: ${transcriptionResult.error}`);
      }

      process.steps.transcription.status = 'completed';
      process.progress = 50;
      this.log(`✅ Paso 2 completado: Transcripción exitosa: ${transcriptionResult.text.substring(0, 100)}...`);

      let translatedText = transcriptionResult.text;

      // Paso 3: Traducir texto
      if (options.enableTranslation && options.targetLanguage !== 'auto') {
        process.steps.translation.status = 'processing';
        process.progress = 60;
        this.log(`🌍 Paso 3: Traduciendo texto...`);

        // Logs detallados del paso de traducción
        this.log('\n' + '='.repeat(80));
        this.log('📋 PASO 3: TRADUCCIÓN DE TEXTO');
        this.log('='.repeat(80));
        this.log(`📝 Texto original (${transcriptionResult.text.length} caracteres):`);
        this.log(`"${transcriptionResult.text}"`);
        this.log(`🌍 Idioma origen: ${options.sourceLanguage}`);
        this.log(`🎯 Idioma destino: ${options.targetLanguage}`);
        this.log(`⚙️ Traducción habilitada: ${options.enableTranslation}`);

        if (options.enableTranslation && options.targetLanguage !== 'auto') {
          process.steps.translation.status = 'processing';
          process.progress = 60;
          this.log(`\n🔄 [INICIANDO TRADUCCIÓN] Status: processing | Progreso: ${process.progress}%`);

          // Intentar con cada servicio en orden
          let translationResult = null;
          const services = ['HybridTranslationService', 'TransformersTranslationService', 'LibreTranslateService'];

          for (let i = 0; i < services.length; i++) {
            const serviceName = services[i];
            this.log(`\n🔍 [INTENTO ${i + 1}/${services.length}] Probando servicio: ${serviceName}`);

            try {
              if (serviceName === 'HybridTranslationService') {
                this.log('🌐 [HYBRID] Usando Google Translate + Fallback...');
                translationResult = await HybridTranslationService.translate(
                  transcriptionResult.text,
                  options.sourceLanguage,
                  options.targetLanguage
                );
              } else if (serviceName === 'TransformersTranslationService') {
                this.log('🤖 [TRANSFORMERS.JS] Cargando modelo de IA local...');
                const { TransformersTranslationService } = await import('./transformersTranslationService.js');
                translationResult = await TransformersTranslationService.translate(
                  transcriptionResult.text,
                  options.sourceLanguage,
                  options.targetLanguage
                );
              } else if (serviceName === 'LibreTranslateService') {
                this.log('🔄 [LIBRETRANSLATE] Intentando servicio local...');
                translationResult = await LibreTranslateService.translate(
                  transcriptionResult.text,
                  options.sourceLanguage,
                  options.targetLanguage
                );
              }

              this.log(`📊 [RESULTADO ${serviceName}]:`);
              this.log(`  ✅ Success: ${translationResult.success}`);
              this.log(`  🔧 Servicio: ${translationResult.service}`);

              if (translationResult.success) {
                this.log(`  🌍 Traducción: "${translationResult.translatedText}"`);
                this.log(`  📈 Confidence: ${translationResult.confidence || 'N/A'}`);
                this.log(`  ⏱️ Tiempo: ${translationResult.processingTime || 'N/A'}ms`);

                if (translationResult.fallback) {
                  this.log(`  ⚠️  Es Fallback: ${translationResult.message}`);
                }

                process.steps.translation.status = 'completed';
                process.progress = 75;

                // CRITICAL FIX: Actualizar el texto traducido para usarlo en el siguiente paso
                translatedText = translationResult.translatedText;

                this.log(`\n✅ [ÉXITO] ${serviceName} funcionó correctamente!`);
                this.log(`📈 [PROGRESO] Status: completed | Progreso: ${process.progress}%`);
                this.log(`✅ Paso 3 completado: Traducción exitosa (${translationResult.service})`);
                break; // Salir del bucle si funcionó

              } else {
                this.log(`  ❌ Error: ${translationResult.error}`);
                this.log(`🔄 [CONTINUAR] Probando siguiente servicio...`);
              }

            } catch (serviceError) {
              this.log(`  ❌ Error crítico ${serviceName}: ${serviceError.message}`);
              this.log(`🔄 [CONTINUAR] Probando siguiente servicio...`);
            }
          }

          if (!translationResult || !translationResult.success) {
            this.log(`\n⚠️ [TODOS FALLARON] Usando texto original sin traducción`);
            translationResult = {
              success: true,
              originalText: transcriptionResult.text,
              translatedText: transcriptionResult.text,
              sourceLanguage: options.sourceLanguage,
              targetLanguage: options.targetLanguage,
              service: 'original-text',
              fallback: true,
              message: 'Todos los servicios de traducción fallaron'
            };
            process.steps.translation.status = 'skipped';
            this.log('⚠️ Traducción fallida, usando texto original', 'warn');
          }

          // Resumen del paso 3
          this.log('\n' + '-'.repeat(80));
          this.log('📋 [RESUMEN PASO 3] TRADUCCIÓN COMPLETADA');
          this.log('-'.repeat(80));
          this.log(`✅ Status final: ${process.steps.translation.status}`);
          this.log(`🔧 Servicio usado: ${translationResult.service}`);
          this.log(`📝 Longitud original: ${transcriptionResult.text ? transcriptionResult.text.length : 0} chars`);
          this.log(`🌍 Longitud traducida: ${translationResult.translatedText ? translationResult.translatedText.length : 0} chars`);
          this.log(`🎯 Idiomas: ${translationResult.sourceLanguage} → ${translationResult.targetLanguage}`);
          this.log(`⏱️ Timestamp: ${new Date().toISOString()}`);
          this.log('='.repeat(80) + '\n');

        } else {
        }
      }

      // Paso 4: Generar audio doblado
      let dubbedAudioPath = audioPath; // Por defecto, usar audio original

      if (options.enableDubbing && translatedText && translatedText.length > 0) {
        process.steps.dubbing.status = 'processing';
        process.progress = 85;
        this.log(`🎙️ Paso 4: Generando audio doblado...`);

        try {
          // 4.1 Detectar género de la voz original (o usar el especificado manualmente)
          let detectedGender = 'male';

          if (options.gender) {
            // Usar género especificado manualmente
            detectedGender = options.gender.toLowerCase();
            this.log(`👤 Género especificado manualmente: ${detectedGender.toUpperCase()}`);
          } else {
            // Auto-detectar género
            this.log(`🔍 Detectando género de la voz original...`);
            try {
              const genderResult = await GenderDetectionService.detectGender(audioPath);
              detectedGender = genderResult.gender;
              this.log(`   🚹/🚺 Género detectado: ${detectedGender.toUpperCase()} (Confianza: ${(genderResult.confidence * 100).toFixed(0)}%)`);
            } catch (genderError) {
              this.log(`   ⚠️ Error detectando género, usando default (male): ${genderError.message}`);
            }
          }

          // Ajustar parámetros según el género para mejorar la calidad
          const synthesisOptions = {
            speed: 1.0,
            gender: detectedGender
          };

          // Si es femenino, ajustar parámetros para que suene más agudo y claro
          if (detectedGender === 'female') {
            synthesisOptions.lengthScale = 0.85;  // Hablar un poco más rápido (más agudo)
            synthesisOptions.noiseScale = 0.4;    // Menos ruido (más claro)
            this.log(`   🎵 Aplicando ajustes para voz femenina`);
          }

          let dubbingResult;

          // Estrategia: Hombres con Piper (local), Mujeres con Edge TTS (mejor calidad)
          if (detectedGender === 'female') {
            // Voces femeninas: Intentar Edge TTS primero
            this.log(`🎤 Usando Edge TTS para voz femenina...`);
            dubbingResult = await EdgeTTSService.synthesize(
              translatedText,
              options.targetLanguage || translationResult.targetLanguage,
              null,
              synthesisOptions
            );

            // Si Edge TTS falla, usar Piper como fallback
            if (!dubbingResult.success) {
              this.log(`⚠️ Edge TTS falló, usando Piper TTS como fallback...`);
              dubbingResult = await PiperTTSService.synthesize(
                translatedText,
                options.targetLanguage || translationResult.targetLanguage,
                null,
                synthesisOptions
              );
            }
          } else {
            // Voces masculinas: Usar Piper TTS directamente (más rápido y local)
            this.log(`🎤 Usando Piper TTS para voz masculina...`);
            dubbingResult = await PiperTTSService.synthesize(
              translatedText,
              options.targetLanguage || translationResult.targetLanguage,
              null,
              synthesisOptions
            );
          }

          if (dubbingResult.success) {
            dubbedAudioPath = dubbingResult.audioPath;

            // Si usamos Piper TTS, estirar el audio para que coincida con la duración original
            if (dubbingResult.service === 'piper-tts') {
              this.log(`🔧 Ajustando duración del audio Piper TTS para sincronización...`);
              try {
                const stretchedAudioPath = await VideoService.stretchAudioToMatch(
                  dubbedAudioPath,
                  originalAudioDuration
                );
                dubbedAudioPath = stretchedAudioPath;
                this.log(`✅ Audio estirado para coincidir con duración original`);
              } catch (stretchError) {
                this.log(`⚠️ No se pudo estirar el audio, usando original: ${stretchError.message}`, 'warn');
              }
            }

            process.steps.dubbing.status = 'completed';
            this.log(`✅ Paso 4 completado: Audio doblado generado`);
          } else {
            this.log('⚠️ Doblaje fallido, usando audio original', 'warn');
            process.steps.dubbing.status = 'skipped';
            process.progress = 85;
          }
        } catch (dubError) {
          this.log(`⚠️ Error en doblaje: ${dubError.message}`, 'warn');
          process.steps.dubbing.status = 'skipped';
          process.steps.dubbing.error = dubError.message;
        }
      }

      // Paso 5: Unir audio doblado al video original
      process.steps.merging.status = 'processing';
      process.progress = 90;
      this.log(`🎬 Paso 5: Uniendo audio doblado al video...`);

      const outputPath = path.resolve(__dirname, '../../uploads', `processed-${processId}-${videoName}.mp4`);

      try {
        await VideoService.mergeAudioWithVideo(process.videoPath, dubbedAudioPath, outputPath);

        process.steps.merging.status = 'completed';
        process.progress = 100;
        process.status = 'completed';

        process.result = {
          videoPath: outputPath,
          transcriptPath: transcriptionResult.outputPath,
          originalText: transcriptionResult.text,
          translatedText: translatedText,
          dubbedAudioPath: dubbedAudioPath,
          processingTime: Date.now() - process.startTime.getTime(),
          steps: process.steps
        };

        this.log(`✅ Proceso ${processId} completado exitosamente!`);

      } catch (error) {
        this.log(`❌ Error en proceso ${processId}: ${error.message}`, 'error');
        process.status = 'failed';
        process.error = error.message;
        process.progress = 0;
      }
    } catch (processError) {
      this.log(`❌ Error crítico en processManager: ${processError.message}`, 'error');
      if (process) {
        process.status = 'failed';
        process.error = processError.message;
      }
    }
  }

  // Obtener estado de un proceso
  getProcess(processId) {
    return this.processes.get(processId) || {
      status: 'not_found',
      message: `Proceso ${processId} no encontrado`
    };
  }

  // Obtener todos los procesos
  getAllProcesses() {
    return Array.from(this.processes.values()).map(p => ({
      id: p.id,
      status: p.status,
      progress: p.progress,
      videoPath: p.videoPath,
      startTime: p.startTime,
      steps: p.steps
    }));
  }

  // Obtener procesos activos
  getActiveProcesses() {
    return Array.from(this.processes.values()).filter(p => p.status === 'processing');
  }

  // Limpiar procesos antiguos
  cleanupOldProcesses(maxAgeHours = 24) {
    const now = Date.now();
    let cleaned = 0;

    for (const [processId, process] of this.processes.entries()) {
      if (process.status === 'completed' || process.status === 'failed') {
        const ageInMs = now - process.startTime?.getTime() || 0;
        const maxAgeInMs = maxAgeHours * 60 * 60 * 1000;

        if (ageInMs > maxAgeInMs) {
          this.processes.delete(processId);
          cleaned++;
        }
      }
    }

    console.log(`🧹 Limpieza de procesos: ${cleaned} procesos eliminados`);
    return cleaned;
  }

  // Cancelar un proceso
  cancelProcess(processId) {
    const process = this.processes.get(processId);

    if (process && process.status === 'processing') {
      process.status = 'cancelled';
      process.progress = 0;
      console.log(`🚫 Proceso ${processId} cancelado`);
      return true;
    }
  }

  // Obtener estadísticas
  getStats() {
    const allProcesses = this.getAllProcesses();
    const activeProcesses = this.getActiveProcesses();

    return {
      total: allProcesses.length,
      active: activeProcesses.length,
      completed: allProcesses.filter(p => p.status === 'completed').length,
      failed: allProcesses.filter(p => p.status === 'failed').length,
      cancelled: allProcesses.filter(p => p.status === 'cancelled').length
    };
  }
  // Reiniciar (opcional)
  restartAllProcesses() {
    console.log('🔄 Reiniciando todos los procesos...');

    const activeProcesses = this.getActiveProcesses();

    activeProcesses.forEach(process => {
      process.status = 'pending';
    });

    return activeProcesses.length;
  }
}