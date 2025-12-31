import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import ffmpegPath from 'ffmpeg-static';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class PiperTTSService {
  static config = {
    piperPath: process.env.PIPER_PATH || path.join(__dirname, '../../bin/piper/piper.exe'),
    modelsPath: process.env.PIPER_MODELS_PATH || path.join(__dirname, '../../bin/piper'),
    outputPath: path.join(__dirname, '../../temp/dubs'),
    // Solo voces masculinas (las femeninas usan Edge TTS)
    defaultVoices: {
      'es': 'es_ES-davefx-medium',      // Voz masculina española
      'en': 'en_US-kusal-medium',
      'fr': 'fr_FR-siwis-medium',
      'de': 'de_DE-thorsten-medium',
      'it': 'it_IT-riccardo-medium',
      'pt': 'pt_BR-edresson-medium'
    }
  };

  /**
   * Obtener voz según idioma (solo masculinas)
   */
  static getVoiceFor(language = 'es') {
    const langBase = language.split('-')[0].toLowerCase();
    return this.config.defaultVoices[langBase] || this.config.defaultVoices['es'];
  }

  // Sintetizar texto a voz con Piper TTS
  static async synthesize(text, language = 'es', voice = null, options = {}) {
    try {
      // Validar parámetros
      if (!text || text.trim().length === 0) {
        throw new Error('El texto para sintetizar no puede estar vacío');
      }

      if (text.length > 10000) {
        throw new Error('El texto es demasiado largo (máximo 10,000 caracteres)');
      }


      // Determinar voz (solo masculinas)
      const selectedVoice = voice || this.getVoiceFor(language);

      // Asegurar que el directorio de salida existe
      if (!fs.existsSync(this.config.outputPath)) {
        fs.mkdirSync(this.config.outputPath, { recursive: true });
      }

      // Generar nombre de archivo único
      const timestamp = Date.now();
      const filename = `piper-${language}-${timestamp}.wav`;
      const outputPath = path.join(this.config.outputPath, filename);

      console.log(`🎵 Sintetizando texto con Piper TTS (voz: ${selectedVoice})`);

      // Ejecutar Piper TTS
      const result = await this.executePiper(text, selectedVoice, outputPath, options);

      if (result.success) {
        // Obtener información del archivo generado
        const stats = fs.statSync(outputPath);
        const duration = await this.getAudioDuration(outputPath);

        return {
          success: true,
          text: text,
          language: language,
          voice: selectedVoice,
          audioPath: outputPath,
          duration: duration,
          size: stats.size,
          sampleRate: 22050, // Piper usa 22050Hz por defecto
          processingTime: result.processingTime,
          service: 'piper-tts'  // Identificador del servicio
        };
      } else {
        throw new Error(result.error);
      }

    } catch (error) {
      console.error('❌ Error en Piper TTS:', error.message);

      // Intentar fallback con una voz más básica
      const fallbackResult = await this.tryFallbackSynthesis(text, language);
      if (fallbackResult.success) {
        return fallbackResult;
      }

      return {
        success: false,
        error: error.message,
        text: text,
        language: language
      };
    }
  }

  // Ejecutar comando Piper TTS
  static async executePiper(text, voice, outputPath, options = {}) {
    return new Promise((resolve) => {
      const startTime = Date.now();

      // Construir argumentos para Piper
      const args = [
        '--model', path.join(this.config.modelsPath, `${voice}.onnx`),
        '--output_file', outputPath
      ];

      // Agregar opciones adicionales
      if (options.noiseScale) args.push('--noise_scale', options.noiseScale.toString());
      if (options.lengthScale) args.push('--length_scale', options.lengthScale.toString());
      if (options.noiseW) args.push('--noise_w', options.noiseW.toString());

      // Ejecutar Piper
      // Usar archivo temporal para el texto (más seguro en Windows que stdin pipe)
      const tempTextPath = outputPath + '.txt';
      fs.writeFileSync(tempTextPath, text, 'utf8');

      // Modificamos para usar cat/type o simplemente leer del archivo
      // Piper lee de stdin by default. Podemos pasar el file stream como stdio[0]
      const textFile = fs.openSync(tempTextPath, 'r');

      const piper = spawn(this.config.piperPath, args, {
        stdio: [textFile, 'pipe', 'pipe'] // stdin desde archivo, stdout/err pipe
      });

      // piper.stdin.write(text); // Ya no es necesario
      // piper.stdin.end();

      let stdout = '';
      let stderr = '';

      piper.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      piper.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      piper.on('error', (err) => {
        console.error(`❌ Error ejecutando Piper: ${err.message}`);
        resolve({
          success: false,
          error: `Error al iniciar Piper: ${err.message} (Intenta instalar piper o verificar PIPER_PATH)`,
          processingTime: Date.now() - startTime
        });
      });

      piper.on('close', (code) => {
        const processingTime = Date.now() - startTime;

        if (code === 0 && fs.existsSync(outputPath)) {
          // Limpieza archivo temporal
          try { fs.closeSync(textFile); if (fs.existsSync(tempTextPath)) fs.unlinkSync(tempTextPath); } catch (e) { }

          resolve({
            success: true,
            processingTime: processingTime,
            stdout: stdout,
            stderr: stderr
          });
        } else {
          try { fs.closeSync(textFile); } catch (e) { }
          resolve({
            success: false,
            error: `Piper falló con código ${code}: ${stderr}`,
            processingTime: processingTime
          });
        }
      });

      // Timeout para evitar que el proceso se cuelgue indefinidamente
      const timeout = setTimeout(() => {
        piper.kill();
        resolve({
          success: false,
          error: 'Timeout en la síntesis de voz (120s)',
          processingTime: Date.now() - startTime
        });
      }, 120000); // 120 segundos (aumentado para textos largos)

      piper.on('close', () => {
        clearTimeout(timeout);
      });
    });
  }

  // Fallback con una voz más simple
  static async tryFallbackSynthesis(text, language) {
    try {
      console.warn(`⚠️ FALLBACK: Piper TTS falló. Usando generador de tonos básico.`);
      console.warn(`ℹ️ Verifica que el binario de Piper exista en: ${this.config.piperPath}`);
      console.warn(`ℹ️ Y que los modelos existan en: ${this.config.modelsPath}`);

      // Usar FFmpeg para generar un tono de audio simulado (ya que Piper no está instalado)
      console.warn('⚠️ Generando audio simulado con FFmpeg (Piper no encontrado)');

      const fallbackVoice = 'ffmpeg-mock';
      const timestamp = Date.now();
      const filename = `fallback-mock-${timestamp}.wav`;
      const outputPath = path.join(this.config.outputPath, filename);

      await new Promise((resolve, reject) => {
        const args = [
          '-f', 'lavfi',
          '-i', 'sine=frequency=220:duration=2', // Tono de 2 segundos
          '-c:a', 'pcm_s16le',
          '-ar', '22050',
          '-ac', '1',
          '-y',
          outputPath
        ];

        console.log(`🎤 Ejecutando FFmpeg Mock: ${ffmpegPath} ${args.join(' ')}`);

        const ffmpeg = spawn(ffmpegPath, args);

        ffmpeg.on('error', (err) => {
          console.error('❌ Error spawn FFmpeg Fallback:', err.message);
          reject(err);
        });

        ffmpeg.stderr.on('data', (d) => {
          // Reducir ruido, solo mostrar errores o warning
          const msg = d.toString();
          if (msg.toLowerCase().includes('error')) console.log(`[ffmpeg-mock] ${msg.trim()}`);
        });

        ffmpeg.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(`FFmpeg falló con código ${code}`));
        });
      });

      if (fs.existsSync(outputPath)) {
        const stats = fs.statSync(outputPath);
        return {
          success: true,
          text: text,
          language: language,
          voice: fallbackVoice,
          audioPath: outputPath,
          duration: 2.0,
          size: stats.size,
          fallback: true,
          mock: true,
          service: 'ffmpeg-mock' // Identificador del servicio para el fallback
        };
      }

      throw new Error('No se pudo generar el audio simulado');
    } catch (error) {
      return {
        success: false,
        error: `Fallback fallido: ${error.message}`
      };
    }
  }

  // Obtener duración del audio (estimación básica)
  static async getAudioDuration(audioPath) {
    try {
      const stats = fs.statSync(audioPath);
      // Estimación: 16-bit, mono, 22.05kHz
      return stats.size / (22050 * 2);
    } catch (error) {
      return 0;
    }
  }

  // Verificar disponibilidad de Piper
  static async checkPiperAvailability() {
    try {
      const { spawn } = await import('child_process');

      return new Promise((resolve) => {
        const piper = spawn(this.config.piperPath, ['--help']);
        let output = '';

        piper.stdout.on('data', (data) => {
          output += data.toString();
        });

        piper.on('close', (code) => {
          resolve({
            available: code === 0,
            output: output,
            piperPath: this.config.piperPath
          });
        });

        setTimeout(() => {
          piper.kill();
          resolve({
            available: false,
            error: 'Timeout checking Piper',
            piperPath: this.config.piperPath
          });
        }, 5000);
      });
    } catch (error) {
      return {
        available: false,
        error: error.message,
        piperPath: this.config.piperPath
      };
    }
  }

  // Obtener voces disponibles
  static getAvailableVoices() {
    return this.languageVoiceMap;
  }

  // Limpiar archivos de audio antiguos
  static cleanupOldAudio(maxAgeHours = 24) {
    try {
      if (!fs.existsSync(this.config.outputPath)) return 0;

      const files = fs.readdirSync(this.config.outputPath);
      const now = Date.now();
      const maxAge = maxAgeHours * 60 * 60 * 1000;

      let cleaned = 0;
      files.forEach(file => {
        if (file.endsWith('.wav') || file.endsWith('.mp3')) {
          const filePath = path.join(this.config.outputPath, file);
          const stats = fs.statSync(filePath);

          if (now - stats.mtime.getTime() > maxAge) {
            fs.unlinkSync(filePath);
            cleaned++;
          }
        }
      });

      console.log(`🧹 Limpieza de audio TTS: ${cleaned} archivos eliminados`);
      return cleaned;
    } catch (error) {
      console.error('❌ Error en limpieza de audio TTS:', error.message);
      return 0;
    }
  }

  // Configurar el servicio
  static configure(config) {
    this.config = { ...this.config, ...config };
  }
}