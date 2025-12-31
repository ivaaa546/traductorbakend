import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PiperTTSService } from '../src/services/piperTTSService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BACKEND_ROOT = path.resolve(__dirname, '..');

// Configure Piper with local paths
PiperTTSService.configure({
    piperPath: path.join(BACKEND_ROOT, 'bin', 'piper', 'piper.exe'),
    modelsPath: path.join(BACKEND_ROOT, 'bin', 'piper'), // Models are in the same dir as piper.exe
    outputPath: path.join(BACKEND_ROOT, 'temp', 'dubs')
});

async function generateAudio() {
    try {
        // Find the most recent translation file
        const translationsDir = path.join(BACKEND_ROOT, 'temp', 'translations');

        if (!fs.existsSync(translationsDir)) {
            console.error('❌ No se encontró el directorio de traducciones');
            return;
        }

        const files = fs.readdirSync(translationsDir)
            .filter(f => f.startsWith('translation-') && f.endsWith('.json'))
            .sort()
            .reverse();

        if (files.length === 0) {
            console.error('❌ No se encontraron archivos de traducción');
            return;
        }

        const translationFile = path.join(translationsDir, files[0]);
        console.log(`📄 Usando archivo de traducción: ${files[0]}`);

        // Load translation
        const translation = JSON.parse(fs.readFileSync(translationFile, 'utf-8'));

        if (!translation.translatedText) {
            console.error('❌ El archivo no contiene texto traducido');
            return;
        }

        console.log(`📝 Texto a sintetizar (${translation.translatedText.length} caracteres):`);
        console.log(translation.translatedText.substring(0, 200) + '...\n');

        // Generate audio
        console.log('🎙️ Generando audio con Piper TTS...');
        const result = await PiperTTSService.synthesize(
            translation.translatedText,
            translation.targetLanguage || 'es',
            'es_ES-davefx-medium' // Using the downloaded model
        );

        if (result.success) {
            console.log('✅ Audio generado exitosamente!');
            console.log(`📁 Ruta: ${result.audioPath}`);
            console.log(`⏱️  Duración: ${result.duration?.toFixed(2)}s`);
            console.log(`📦 Tamaño: ${(result.size / 1024).toFixed(2)} KB`);
            console.log(`🎵 Voz: ${result.voice}`);
        } else {
            console.error('❌ Error al generar audio:', result.error);
        }

    } catch (error) {
        console.error('❌ Error:', error.message);
        console.error(error.stack);
    }
}

generateAudio();
