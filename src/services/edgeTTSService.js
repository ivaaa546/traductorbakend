import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { EdgeTTS } from 'node-edge-tts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class EdgeTTSService {
    static config = {
        outputPath: path.join(__dirname, '../../temp/dubs'),
        // Voces de Edge TTS por idioma y género
        voices: {
            'es': {
                male: 'es-MX-JorgeNeural',      // Voz masculina mexicana
                female: 'es-MX-DaliaNeural'     // Voz femenina mexicana
            },
            'en': {
                male: 'en-US-GuyNeural',
                female: 'en-US-JennyNeural'
            },
            'fr': {
                male: 'fr-FR-HenriNeural',
                female: 'fr-FR-DeniseNeural'
            },
            'de': {
                male: 'de-DE-ConradNeural',
                female: 'de-DE-KatjaNeural'
            },
            'it': {
                male: 'it-IT-DiegoNeural',
                female: 'it-IT-ElsaNeural'
            },
            'pt': {
                male: 'pt-BR-AntonioNeural',
                female: 'pt-BR-FranciscaNeural'
            }
        }
    };

    /**
     * Obtener voz según idioma y género
     */
    static getVoiceFor(language = 'es', gender = 'male') {
        const langBase = language.split('-')[0].toLowerCase();
        const voices = this.config.voices[langBase] || this.config.voices['es'];

        if (gender === 'female' && voices.female) return voices.female;
        if (gender === 'male' && voices.male) return voices.male;

        return voices.male || voices.female || 'es-MX-JorgeNeural';
    }

    /**
     * Sintetizar texto a voz con Edge TTS
     */
    static async synthesize(text, language = 'es', voice = null, options = {}) {
        try {
            // Validar texto
            if (!text || text.trim().length === 0) {
                throw new Error('El texto para sintetizar no puede estar vacío');
            }

            // Asegurar directorio de salida
            if (!fs.existsSync(this.config.outputPath)) {
                fs.mkdirSync(this.config.outputPath, { recursive: true });
            }

            // Determinar voz
            const selectedVoice = voice || this.getVoiceFor(language, options.gender || 'male');

            // Generar nombre de archivo
            const timestamp = Date.now();
            const filename = `edge-${language}-${timestamp}.mp3`;
            const outputPath = path.join(this.config.outputPath, filename);

            console.log(`🎵 Sintetizando con Edge TTS (voz: ${selectedVoice})`);

            const startTime = Date.now();

            try {
                // Configurar velocidad si se especifica
                let rate = 'default';
                if (options.speed && options.speed !== 1.0) {
                    rate = `${options.speed > 1 ? '+' : ''}${Math.round((options.speed - 1) * 100)}%`;
                }

                // Crear instancia de Edge TTS con configuración
                const tts = new EdgeTTS({
                    voice: selectedVoice,
                    lang: language,
                    rate: rate,
                    pitch: 'default',
                    volume: 'default',
                    outputFormat: 'audio-24khz-48kbitrate-mono-mp3'
                });

                // Generar audio y guardar directamente
                await tts.ttsPromise(text, outputPath);

                // Verificar que se generó el archivo
                if (!fs.existsSync(outputPath)) {
                    throw new Error('Edge TTS no generó el archivo de audio');
                }

                const stats = fs.statSync(outputPath);
                const processingTime = Date.now() - startTime;

                console.log(`✅ Edge TTS completado en ${processingTime}ms`);

                return {
                    success: true,
                    text: text,
                    language: language,
                    voice: selectedVoice,
                    audioPath: outputPath,
                    duration: 0,
                    size: stats.size,
                    sampleRate: 24000,
                    processingTime: processingTime,
                    service: 'edge-tts'
                };

            } catch (execError) {
                console.error('❌ Error ejecutando Edge TTS:', execError.message);
                throw new Error(`Edge TTS falló: ${execError.message}`);
            }

        } catch (error) {
            console.error('❌ Error en EdgeTTSService:', error.message);
            return {
                success: false,
                error: error.message,
                text: text,
                language: language,
                service: 'edge-tts'
            };
        }
    }

    /**
     * Verificar disponibilidad de Edge TTS
     */
    static async checkAvailability() {
        try {
            const tts = new EdgeTTS();
            return {
                available: true,
                service: 'node-edge-tts',
                version: 'node-package'
            };
        } catch (error) {
            return {
                available: false,
                error: error.message,
                service: 'node-edge-tts'
            };
        }
    }

    /**
     * Limpiar archivos antiguos
     */
    static cleanupOldAudio(maxAgeHours = 24) {
        try {
            if (!fs.existsSync(this.config.outputPath)) return 0;

            const files = fs.readdirSync(this.config.outputPath);
            const now = Date.now();
            const maxAge = maxAgeHours * 60 * 60 * 1000;

            let cleaned = 0;
            files.forEach(file => {
                if (file.startsWith('edge-') && (file.endsWith('.mp3') || file.endsWith('.wav'))) {
                    const filePath = path.join(this.config.outputPath, file);
                    const stats = fs.statSync(filePath);

                    if (now - stats.mtime.getTime() > maxAge) {
                        fs.unlinkSync(filePath);
                        cleaned++;
                    }
                }
            });

            console.log(`🧹 Limpieza de audio Edge TTS: ${cleaned} archivos eliminados`);
            return cleaned;
        } catch (error) {
            console.error('❌ Error en limpieza de audio Edge TTS:', error.message);
            return 0;
        }
    }
}
