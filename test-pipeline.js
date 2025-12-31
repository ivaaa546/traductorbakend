// Test completo del pipeline con traducción híbrida
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Importar servicios dinámicamente para evitar errores de importación
let ProcessManager, WhisperService;

async function loadServices() {
  try {
    const processManagerModule = await import('./src/services/processManager.js');
    ProcessManager = processManagerModule.ProcessManager;
    
    const whisperModule = await import('./src/services/whisperService.js');
    WhisperService = whisperModule.WhisperService;
    
    console.log('✅ Servicios cargados exitosamente');
    return true;
  } catch (error) {
    console.error('❌ Error cargando servicios:', error.message);
    return false;
  }
}

async function testFullPipeline() {
  console.log('🧪 Test completo del pipeline de traducción...');
  
  try {
    // Cargar servicios
    const servicesLoaded = await loadServices();
    if (!servicesLoaded) {
      return;
    }

    // Verificar Whisper
    console.log('\n📋 Verificando disponibilidad de Whisper...');
    const whisperAvailability = await WhisperService.checkApiAvailability();
    console.log('Whisper disponible:', whisperAvailability.available ? '✅' : '❌');
    
    if (!whisperAvailability.available) {
      console.error('❌ Whisper no disponible, abortando test');
      return;
    }

    // Buscar un video de prueba existente
    const uploadsDir = path.resolve('./uploads');
    const videoFiles = fs.existsSync(uploadsDir) ? 
      fs.readdirSync(uploadsDir).filter(f => f.endsWith('.mp4') || f.endsWith('.avi') || f.endsWith('.mov')) : 
      [];

    if (videoFiles.length === 0) {
      console.log('📹 No se encontraron videos de prueba en uploads/');
      console.log('💡 Por favor, sube un video primero con el endpoint /api/video/upload');
      return;
    }

    const testVideo = path.join(uploadsDir, videoFiles[0]);
    console.log(`📹 Usando video de prueba: ${videoFiles[0]}`);

    // Iniciar proceso completo
    console.log('\n🚀 Iniciando proceso completo de traducción...');
    
    const processManager = new ProcessManager();
    const processInfo = await processManager.startProcess(testVideo, {
      targetLanguage: 'es',
      sourceLanguage: 'auto',
      enableTranslation: true,
      enableDubbing: true
    });

    console.log('📊 Proceso iniciado:');
    console.log('- ID:', processInfo.id);
    console.log('- Status:', processInfo.status);
    console.log('- Video:', processInfo.videoPath);

    // Monitorear progreso
    console.log('\n⏳ Monitoreando progreso...');
    let lastProgress = 0;
    
    const monitorInterval = setInterval(async () => {
      const process = processManager.getProcess(processInfo.id);
      
      if (!process) {
        console.log('❌ Proceso no encontrado');
        clearInterval(monitorInterval);
        return;
      }

      if (process.progress !== lastProgress) {
        console.log(`📈 Progreso: ${process.progress}% - ${process.status}`);
        
        // Mostrar estado de cada paso
        Object.entries(process.steps).forEach(([step, info]) => {
          if (info.status !== lastProgress && info.status !== 'pending') {
            console.log(`  ${step}: ${info.status}`);
          }
        });
        
        lastProgress = process.progress;
      }

      if (process.status === 'completed') {
        console.log('\n✅ Proceso completado exitosamente!');
        console.log('📊 Resultados:');
        console.log('- Video procesado:', process.result.videoPath);
        console.log('- Transcripción:', process.result.transcriptPath);
        console.log('- Texto original:', process.result.originalText?.substring(0, 100) + '...');
        console.log('- Texto traducido:', process.result.translatedText?.substring(0, 100) + '...');
        console.log('- Audio doblado:', process.result.dubbedAudioPath);
        console.log('- Tiempo total:', Math.round(process.result.processingTime / 1000) + 's');
        
        // Verificar archivos generados
        console.log('\n📁 Archivos generados:');
        
        const tempDir = path.resolve('./temp');
        const checkDirs = ['audio', 'transcripts', 'translations', 'dubs'];
        
        checkDirs.forEach(dir => {
          const dirPath = path.join(tempDir, dir);
          if (fs.existsSync(dirPath)) {
            const files = fs.readdirSync(dirPath);
            console.log(`- ${dir}/: ${files.length} archivos`);
          } else {
            console.log(`- ${dir}/: ❌ no existe`);
          }
        });
        
        clearInterval(monitorInterval);
      } else if (process.status === 'failed') {
        console.log('\n❌ Proceso fallido!');
        console.log('Error:', process.error);
        clearInterval(monitorInterval);
      }
    }, 2000); // Chequear cada 2 segundos

    // Timeout de 5 minutos
    setTimeout(() => {
      console.log('\n⏰ Timeout del test (5 minutos)');
      clearInterval(monitorInterval);
      
      const finalProcess = processManager.getProcess(processInfo.id);
      if (finalProcess && finalProcess.status !== 'completed') {
        console.log('Estado final:', finalProcess.status);
        console.log('Progreso final:', finalProcess.progress + '%');
      }
    }, 5 * 60 * 1000);

  } catch (error) {
    console.error('❌ Error en test del pipeline:', error.message);
    console.error('Stack:', error.stack);
  }
}

// Ejecutar test
testFullPipeline().then(() => {
  console.log('\n🏁 Test del pipeline completado');
  setTimeout(() => process.exit(0), 2000);
}).catch(error => {
  console.error('❌ Error fatal:', error);
  process.exit(1);
});