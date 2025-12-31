import ffmpeg from 'fluent-ffmpeg';
import ffmpegPath from 'ffmpeg-static';
import { path as ffprobePath } from 'ffprobe-static';
import path from 'path';
import { fileURLToPath } from 'url';

ffmpeg.setFfmpegPath(ffmpegPath);
ffmpeg.setFfprobePath(ffprobePath);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class VideoService {
  // Extraer audio de un video
  static async extractAudio(videoPath, outputPath) {
    return new Promise((resolve, reject) => {
      // Cambiar a wav que es universalmente soportado
      const wavPath = outputPath.replace('.mp3', '.wav');

      ffmpeg(videoPath)
        .output(wavPath)
        .audioCodec('pcm_s16le')
        .audioFrequency(16000)
        .audioChannels(1)
        .format('wav')
        .on('end', () => {
          console.log(`✅ Audio extraído como WAV: ${wavPath}`);
          resolve(wavPath);
        })
        .on('error', (err) => {
          console.error('❌ Error extrayendo audio:', err.message);
          reject(err);
        })
        .run();
    });
  }

  // Unir audio doblado al video original
  static async mergeAudioWithVideo(videoPath, audioPath, outputPath) {
    return new Promise((resolve, reject) => {
      ffmpeg(videoPath)
        .input(audioPath)
        .outputOptions([
          '-map 0:v:0',    // Usar video del primer input
          '-map 1:a:0',    // Usar audio del segundo input
          '-c:v copy',     // Copiar video sin recodificar
          '-c:a aac',      // Codificar audio como AAC (compatible)
          '-shortest'      // Cortar al stream más corto
        ])
        .on('end', () => {
          console.log(`✅ Video procesado: ${outputPath}`);
          resolve(outputPath);
        })
        .on('error', (err) => {
          console.error('❌ Error uniendo audio:', err.message);
          reject(err);
        })
        .save(outputPath);
    });
  }

  // Obtener información del video
  static async getVideoInfo(videoPath) {
    return new Promise((resolve, reject) => {
      ffmpeg.ffprobe(videoPath, (err, metadata) => {
        if (err) reject(err);
        else resolve(metadata);
      });
    });
  }

  // Obtener duración del audio en segundos
  static async getAudioDuration(audioPath) {
    return new Promise((resolve, reject) => {
      ffmpeg.ffprobe(audioPath, (err, metadata) => {
        if (err) {
          reject(err);
        } else {
          const duration = metadata.format.duration;
          resolve(duration);
        }
      });
    });
  }

  // Estirar audio para que coincida con una duración específica
  static async stretchAudioToMatch(audioPath, targetDuration) {
    return new Promise(async (resolve, reject) => {
      try {
        // Obtener duración actual del audio
        const currentDuration = await this.getAudioDuration(audioPath);

        // Calcular factor de estiramiento
        const stretchFactor = targetDuration / currentDuration;

        console.log(`🔧 Estirando audio: ${currentDuration.toFixed(2)}s → ${targetDuration.toFixed(2)}s (factor: ${stretchFactor.toFixed(3)})`);

        // Si la diferencia es menor al 5%, no estirar
        if (Math.abs(stretchFactor - 1.0) < 0.05) {
          console.log(`✅ Audio ya está sincronizado (diferencia < 5%)`);
          resolve(audioPath);
          return;
        }

        // Generar nombre de archivo para audio estirado
        const stretchedPath = audioPath.replace('.mp3', '-stretched.mp3').replace('.wav', '-stretched.wav');

        // Usar filtro atempo de FFmpeg para estirar el audio
        // atempo solo acepta valores entre 0.5 y 2.0, así que necesitamos encadenar si es necesario
        const audioFilters = [];
        let remainingFactor = 1 / stretchFactor; // Invertir porque atempo acelera, no ralentiza

        // Encadenar filtros atempo si el factor está fuera del rango 0.5-2.0
        while (remainingFactor > 2.0) {
          audioFilters.push('atempo=2.0');
          remainingFactor /= 2.0;
        }
        while (remainingFactor < 0.5) {
          audioFilters.push('atempo=0.5');
          remainingFactor /= 0.5;
        }
        audioFilters.push(`atempo=${remainingFactor.toFixed(3)}`);

        const filterString = audioFilters.join(',');

        ffmpeg(audioPath)
          .audioFilters(filterString)
          .on('end', () => {
            console.log(`✅ Audio estirado guardado en: ${stretchedPath}`);
            resolve(stretchedPath);
          })
          .on('error', (err) => {
            console.error('❌ Error estirando audio:', err.message);
            reject(err);
          })
          .save(stretchedPath);

      } catch (error) {
        reject(error);
      }
    });
  }
}