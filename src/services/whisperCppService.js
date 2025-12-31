import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configuración de whisper.cpp
const WHISPER_PATH = process.env.WHISPER_CPP_PATH || path.resolve(__dirname, '../../whisper.cpp/Release/whisper-cli.exe');
const MODEL_PATH = process.env.WHISPER_MODEL_PATH || path.resolve(__dirname, '../../whisper.cpp/models/ggml-base.bin');

export class WhisperCppService {
  static async transcribeAudio(audioPath, options = {}) {
    try {
      const {
        language = 'auto',
        modelName = 'base',
        threads = 4,
        temperature = 0,
        outputFormat = 'json'
      } = options;

      console.log(`🔊 Iniciando transcripción con whisper.cpp: ${audioPath}`);

      // Verificar que el archivo existe
      if (!fs.existsSync(audioPath)) {
        throw new Error(`Archivo no encontrado: ${audioPath}`);
      }

      // Verificar que whisper.cpp existe
      if (!fs.existsSync(WHISPER_PATH)) {
        throw new Error(`whisper.cpp no encontrado en: ${WHISPER_PATH}`);
      }

      // Verificar que el modelo existe
      if (!fs.existsSync(MODEL_PATH)) {
        throw new Error(`Modelo no encontrado en: ${MODEL_PATH}`);
      }

      // Generar nombre para archivo de transcripción
      const audioFileName = path.basename(audioPath, path.extname(audioPath));
      const outputDir = path.resolve(__dirname, '../../temp/transcripts');
      const outputPath = path.join(outputDir, `${audioFileName}.json`);

      // Asegurar que el directorio de transcripciones exista
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }

      // Construir argumentos para whisper.cpp
      // Construir argumentos para whisper.cpp
      const args = [
        '-m', MODEL_PATH,                    // Modelo
        '-t', threads.toString(),             // Número de threads
        '-oj',                               // Output JSON
        '-of', path.join(outputDir, audioFileName), // Output file path (sin extensión)
        '-tp', temperature.toString(),        // Temperature
        '-l', language === 'auto' ? 'auto' : language,  // Language
        path.resolve(audioPath)              // Archivo de audio con path absoluto
      ];

      console.log(`🎯 Ejecutando: ${WHISPER_PATH} ${args.join(' ')}`);

      // Ejecutar whisper.cpp
      const result = await new Promise((resolve, reject) => {
        const startTime = Date.now();

        // Para Windows, asegurar paths correctos
        const whisperPath = WHISPER_PATH.replace(/\//g, '\\');
        const modelPath = MODEL_PATH.replace(/\//g, '\\');
        const audioPathResolved = path.resolve(audioPath).replace(/\//g, '\\');
        const outputDirResolved = path.resolve(outputDir).replace(/\//g, '\\');

        console.log(`🎯 Paths resueltos:`);
        console.log(`  Whisper: ${whisperPath}`);
        console.log(`  Modelo: ${modelPath}`);
        console.log(`  Audio: ${audioPathResolved}`);
        console.log(`  Output: ${outputDirResolved}`);

        // Para Windows, usar shell: true para mejor manejo de paths
        const options = {
          shell: true,
          stdio: ['pipe', 'pipe', 'pipe']
        };

        console.log('🎯 Comando completo:', whisperPath, args.join(' '));

        // Para Windows, usar cmd
        const whisperProcess = spawn('cmd', ['/c', `${whisperPath} ${args.join(' ')}`], options);
        let stdout = '';
        let stderr = '';
        let transcriptText = '';

        whisperProcess.stdout.on('data', (data) => {
          const dataStr = data.toString();
          stdout += dataStr;
          console.log(`[whisper] ${dataStr.trim()}`);
        });

        whisperProcess.stderr.on('data', (data) => {
          const dataStr = data.toString();
          stderr += dataStr;
          console.error(`[whisper-error] ${dataStr.trim()}`);
        });

        whisperProcess.on('close', (code) => {
          const processingTime = Date.now() - startTime;
          console.log(`🔚 whisper.cpp terminó con código ${code} en ${processingTime}ms`);
          console.log(`📊 stderr: ${stderr}`);

          if (code === 0) {
            console.log(`✅ whisper.cpp completado exitosamente`);

            // Intentar leer el archivo JSON generado
            try {
              const jsonPath = path.join(outputDirResolved, `${audioFileName}.json`);
              console.log(`🔍 Buscando JSON en: ${jsonPath}`);

              if (fs.existsSync(jsonPath)) {
                const jsonData = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
                console.log(`🔍 JSON generado por whisper.cpp contiene: ${Object.keys(jsonData).join(', ')}`);

                // Verificar si hay transcripción en diferentes formatos
                if (jsonData.transcription && Array.isArray(jsonData.transcription)) {
                  transcriptText = jsonData.transcription.map(seg => seg.text).join(' ');
                  console.log(`📄 Texto extraído de transcripción array: ${transcriptText.substring(0, 100)}...`);
                } else if (jsonData.text) {
                  transcriptText = jsonData.text;
                  console.log(`📄 Texto encontrado en jsonData.text: ${transcriptText.substring(0, 100)}...`);
                } else {
                  console.warn('⚠️ No se encontró texto en la estructura JSON, intentando fallback de búsqueda recursiva...');

                  // Buscar recursivamente en toda la estructura como último recurso
                  const findTextRecursively = (obj) => {
                    if (typeof obj === 'string') return obj;
                    if (typeof obj !== 'object' || obj === null) return '';

                    let foundText = '';
                    for (const [key, value] of Object.entries(obj)) {
                      if (key === 'text' && typeof value === 'string') {
                        foundText = value;
                        break;
                      }

                      // Buscar en arrays
                      if (Array.isArray(value)) {
                        for (const item of value) {
                          const itemText = findTextRecursively(item);
                          if (itemText) {
                            foundText = itemText;
                            break;
                          }
                        }
                      }
                    }
                    return foundText;
                  };

                  transcriptText = findTextRecursively(jsonData);
                  console.log(`📄 Texto encontrado recursivamente: ${transcriptText.substring(0, 100)}...`);
                }

                // Si aún no hay texto, extraer del stdout
                if (!transcriptText) {
                  console.log('📄 Extrayendo texto del stdout como último recurso...');
                  const lines = stdout.split('\n');
                  const transcriptLines = lines.filter(line => {
                    const trimmed = line.trim();
                    return trimmed &&
                      !trimmed.startsWith('[') &&
                      !trimmed.includes('whisper_') &&
                      !trimmed.includes('loading model') &&
                      !trimmed.startsWith('whisper_') &&
                      trimmed.length > 10 &&
                      !trimmed.includes('system_info');
                  });
                  transcriptText = transcriptLines.join(' ');
                  console.log(`📄 Texto extraído de stdout: ${transcriptText.substring(0, 100)}...`);
                }
              }
            } catch (parseError) {
              console.warn('⚠️ Error parseando JSON, usando stdout:', parseError.message);
              transcriptText = stdout;
            }

            resolve({
              success: true,
              text: transcriptText,
              audioPath: audioPath,
              language: language,
              model: modelName,
              processingTime: processingTime,
              outputPath: outputPath,
              method: 'whisper.cpp',
              args: args
            });
          } else {
            console.error(`❌ whisper.cpp falló con código ${code}`);
            reject(new Error(`whisper.cpp falló con código ${code}: ${stderr}`));
          }
        });

        whisperProcess.on('error', (error) => {
          console.error(`❌ Error iniciando whisper.cpp: ${error.message}`);
          reject(new Error(`Error ejecutando whisper.cpp: ${error.message}`));
        });

        // Timeout (10 minutos)
        const timeout = setTimeout(() => {
          console.log('⏰ Timeout, matando proceso...');
          whisperProcess.kill();
          reject(new Error('Timeout en la transcripción (10 minutos)'));
        }, 10 * 60 * 1000);

        whisperProcess.on('close', () => {
          clearTimeout(timeout);
        });
      });

      return result;

    } catch (error) {
      console.error('❌ Error en WhisperCppService:', error.message);
      return {
        success: false,
        error: error.message,
        audioPath: audioPath
      };
    }
  }

  // Método para verificar disponibilidad
  static async checkAvailability() {
    try {
      const checks = {
        whisperExists: fs.existsSync(WHISPER_PATH),
        modelExists: fs.existsSync(MODEL_PATH),
        whisperPath: WHISPER_PATH,
        modelPath: MODEL_PATH
      };

      if (checks.whisperExists && checks.modelExists) {
        // Probar ejecutar con --help
        try {
          await this.runCommand(['--help'], 5000);
          return {
            available: true,
            method: 'whisper.cpp',
            ...checks
          };
        } catch (error) {
          return {
            available: false,
            error: error.message,
            ...checks
          };
        }
      } else {
        return {
          available: false,
          reason: !checks.whisperExists ? 'whisper.cpp no encontrado' : 'Modelo no encontrado',
          ...checks
        };
      }
    } catch (error) {
      return {
        available: false,
        error: error.message
      };
    }
  }

  // Método auxiliar para ejecutar comandos
  static async runCommand(args, timeout = 10000) {
    return new Promise((resolve, reject) => {
      const process = spawn(WHISPER_PATH, args);
      let output = '';

      const timer = setTimeout(() => {
        process.kill();
        reject(new Error('Timeout'));
      }, timeout);

      process.stdout.on('data', (data) => {
        output += data.toString();
      });

      process.on('close', (code) => {
        clearTimeout(timer);
        resolve({ code, output });
      });

      process.on('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
    });
  }

  // Método para obtener información del audio
  static getAudioInfo(audioPath) {
    try {
      const stats = fs.statSync(audioPath);
      return {
        exists: true,
        size: stats.size,
        sizeMB: Math.round(stats.size / 1024 / 1024 * 100) / 100,
        lastModified: stats.mtime,
        extension: path.extname(audioPath).toLowerCase(),
        supportedFormats: ['.wav', '.mp3', '.flac', '.ogg', '.m4a'],
        filename: path.basename(audioPath)
      };
    } catch (error) {
      return {
        exists: false,
        error: error.message
      };
    }
  }

  // Método para limpiar transcripciones antiguas
  static cleanupOldTranscripts(maxAgeHours = 24) {
    try {
      const transcriptsDir = path.join(__dirname, '../../temp/transcripts');
      if (!fs.existsSync(transcriptsDir)) return 0;

      const files = fs.readdirSync(transcriptsDir);
      const now = Date.now();
      const maxAge = maxAgeHours * 60 * 60 * 1000;

      let cleaned = 0;
      files.forEach(file => {
        if (file.endsWith('.json')) {
          const filePath = path.join(transcriptsDir, file);
          const stats = fs.statSync(filePath);

          if (now - stats.mtime.getTime() > maxAge) {
            fs.unlinkSync(filePath);
            cleaned++;
          }
        }
      });

      console.log(`🧹 Limpieza de transcripciones whisper.cpp: ${cleaned} archivos eliminados`);
      return cleaned;
    } catch (error) {
      console.error('❌ Error en limpieza de transcripciones:', error.message);
      return 0;
    }
  }

  // Método para obtener información de rendimiento
  static getPerformanceInfo() {
    return {
      method: 'whisper.cpp',
      estimatedTimePerMinute: 2.5, // 2.5 segundos por minuto de audio
      accuracy: '88%+',
      supportedFormats: ['flac', 'mp3', 'ogg', 'wav'],
      model: 'ggml-base.bin',
      threads: 4,
      languageSupport: '99+ languages',
      requirements: {
        cpu: 'SSE3+ (Windows compatible)',
        memory: '500MB min',
        disk: '150MB for base model'
      }
    };
  }
}