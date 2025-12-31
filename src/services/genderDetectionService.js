import { spawn } from 'child_process';
import ffmpegPath from 'ffmpeg-static';
import path from 'path';

export class GenderDetectionService {

    // Rango de frecuencias humanas típicas
    static PITCH_RANGE = {
        min: 80,   // Hz (Voz masculina grave)
        max: 260   // Hz (Voz femenina aguda)
    };

    // Configuración
    static config = {
        GENDER_THRESHOLD: 160, // Hz - Voces por debajo son masculinas, por encima femeninas (aumentado para reducir falsos positivos)
        SAMPLE_RATE: 16000,
        ANALYSIS_DURATION: 30 // segundos
    };

    /**
     * Detecta el género del hablante en el archivo de audio
     * @param {string} audioPath Ruta al archivo de audio
     * @returns {Promise<{gender: 'male'|'female', pitch: number, confidence: number}>}
     */
    static async detectGender(audioPath) {
        try {
            console.log(`🔍 Analizando género de voz en: ${path.basename(audioPath)}`);

            // 1. Obtener audio crudo (PCM) con FFmpeg
            // Convertimos a mono, 16kHz, 16-bit PCM
            // Tomamos 15 segundos del medio para mejor precisión
            const pcmData = await this.extractRawAudio(audioPath);

            if (pcmData.length === 0) {
                throw new Error('No se pudo extraer audio para análisis');
            }

            // 2. Calcular frecuencia fundamental (Pitch)
            const pitch = this.calculatePitch(pcmData, 16000); // 16kHz sample rate

            // 3. Determinar género
            let gender = 'male';
            let confidence = 0.8; // Confianza base

            if (pitch > this.config.GENDER_THRESHOLD) {
                gender = 'female';
            }

            // Ajustar confianza basado en qué tan lejos está del umbral
            const distance = Math.abs(pitch - this.config.GENDER_THRESHOLD);
            if (distance < 15) confidence = 0.5; // Zona ambigua
            else if (distance > 40) confidence = 0.95; // Muy claro

            console.log(`📊 Análisis de género completado:
      - Pitch detectado: ${pitch.toFixed(2)} Hz
      - Umbral: ${this.config.GENDER_THRESHOLD} Hz
      - Género inferido: ${gender.toUpperCase()}
      - Confianza: ${(confidence * 100).toFixed(0)}%`);

            return {
                gender,
                pitch,
                confidence
            };

        } catch (error) {
            console.error('❌ Error detectando género:', error.message);
            // Default a hombre en caso de error (o lo que sea más común)
            return { gender: 'male', pitch: 0, confidence: 0, error: error.message };
        }
    }

    static async extractRawAudio(audioPath) {
        return new Promise((resolve, reject) => {
            const args = [
                '-i', audioPath,
                '-ss', '0',           // Empezar desde el inicio (o podríamos buscar el medio)
                '-t', '30',           // Analizar máximo 30 segundos
                '-f', 's16le',        // Formato raw PCM 16-bit little endian
                '-ac', '1',           // Mono
                '-ar', '16000',       // 16kHz sample rate
                '-acodec', 'pcm_s16le',
                '-y',
                'pipe:1'              // Salida a stdout
            ];

            const ffmpeg = spawn(ffmpegPath, args);
            const chunks = [];

            ffmpeg.stdout.on('data', (chunk) => {
                chunks.push(chunk);
            });

            ffmpeg.on('close', (code) => {
                if (code === 0) {
                    resolve(Buffer.concat(chunks));
                } else {
                    reject(new Error(`FFmpeg exited with code ${code}`));
                }
            });

            ffmpeg.on('error', (err) => reject(err));
        });
    }

    // Algoritmo YIN simplificado / Autocorrelación para detección de pitch
    static calculatePitch(buffer, sampleRate) {
        // Convertir Buffer a Float32Array (-1.0 a 1.0)
        const float32Audio = new Float32Array(buffer.length / 2);
        for (let i = 0; i < float32Audio.length; i++) {
            // Leer int16 y normalizar
            const int16 = buffer.readInt16LE(i * 2);
            float32Audio[i] = int16 / 32768;
        }

        // Configuración para detección
        const bufferSize = 2048;
        const overlap = 512;
        const pitches = [];

        // Analizar en ventanas
        for (let i = 0; i < float32Audio.length - bufferSize; i += overlap) {
            const chunk = float32Audio.slice(i, i + bufferSize);
            const f0 = this.getPitchYIN(chunk, sampleRate);
            if (f0 > this.PITCH_RANGE.min && f0 < this.PITCH_RANGE.max) {
                pitches.push(f0);
            }
        }

        if (pitches.length === 0) return 0;

        // Calcular mediana para ignorar outliers
        pitches.sort((a, b) => a - b);
        const median = pitches[Math.floor(pitches.length / 2)];

        return median;
    }

    // Implementación simplificada de YIN (Difference Function)
    static getPitchYIN(buffer, sampleRate) {
        const threshold = 0.15; // Un poco más permisivo
        const bufferSize = buffer.length;
        const yinBuffer = new Float32Array(bufferSize / 2);

        // Paso 1: Diferencia Cuadrada
        for (let tau = 0; tau < yinBuffer.length; tau++) {
            yinBuffer[tau] = 0;
            for (let i = 0; i < yinBuffer.length; i++) {
                const delta = buffer[i] - buffer[i + tau];
                yinBuffer[tau] += delta * delta;
            }
        }

        // Paso 2: Diferencia Acumulativa Normalizada
        yinBuffer[0] = 1;
        let runningSum = 0;
        for (let tau = 1; tau < yinBuffer.length; tau++) {
            runningSum += yinBuffer[tau];
            yinBuffer[tau] *= tau / runningSum;
        }

        // Paso 3: Mínimo Absoluto
        let tauEstimate = -1;
        for (let tau = 2; tau < yinBuffer.length; tau++) {
            if (yinBuffer[tau] < threshold) {
                while (tau + 1 < yinBuffer.length && yinBuffer[tau + 1] < yinBuffer[tau]) {
                    tau++;
                }
                tauEstimate = tau;
                break;
            }
        }

        // Si no encontramos un buen match, buscamos el mínimo global
        if (tauEstimate === -1) {
            let minVal = 1000;
            for (let tau = 2; tau < yinBuffer.length; tau++) {
                if (yinBuffer[tau] < minVal) {
                    minVal = yinBuffer[tau];
                    tauEstimate = tau;
                }
            }
        }

        if (tauEstimate !== -1) {
            return sampleRate / tauEstimate;
        }

        return -1;
    }
}
