// Script de monitoreo en tiempo real
import axios from 'axios';

async function monitorProcess(processId) {
  console.log(`🔍 Iniciando monitoreo en tiempo real del proceso: ${processId}`);
  
  let lastStatus = '';
  let checkCount = 0;
  const maxChecks = 60; // 2 minutos máximo
  
  const checkInterval = setInterval(async () => {
    checkCount++;
    
    try {
      const response = await axios.get(`http://localhost:3000/api/video/status/${processId}`);
      const process = response.data;
      
      // Mostrar estado si cambió
      if (process.status !== lastStatus) {
        console.log(`\n📊 [${new Date().toLocaleTimeString()}] Estado cambiado: ${process.status} (${process.progress}%)`);
        lastStatus = process.status;
        
        // Mostrar detalles de cada paso
        console.log('📋 Detalles de pasos:');
        Object.entries(process.steps).forEach(([step, info]) => {
          const icon = info.status === 'completed' ? '✅' : 
                     info.status === 'processing' ? '🔄' : 
                     info.status === 'failed' ? '❌' : '⏳';
          console.log(`  ${icon} ${step}: ${info.status}`);
        });
      }
      
      // Mostrar progreso si cambió
      if (process.progress) {
        // Usar console.log en vez de process.stdout.write
        console.log(`\r⏳ Progreso: ${process.progress}%   `);
      }
      
      // Si el proceso terminó
      if (process.status === 'completed') {
        clearInterval(checkInterval);
        console.log('\n\n🎉 ¡PROCESO COMPLETADO EXITOSAMENTE!');
        console.log('📊 Resultados finales:');
        console.log(`📹 Video procesado: ${process.result?.videoPath || 'N/A'}`);
        console.log(`📝 Transcripción: ${process.result?.transcriptPath || 'N/A'}`);
        console.log(`🌍 Texto original: ${process.result?.originalText?.substring(0, 100) || 'N/A'}...`);
        console.log(`🔤 Texto traducido: ${process.result?.translatedText?.substring(0, 100) || 'N/A'}...`);
        console.log(`🎙️ Audio doblado: ${process.result?.dubbedAudioPath || 'N/A'}`);
        console.log(`⏱️ Tiempo total: ${process.result?.processingTime ? Math.round(process.result.processingTime / 1000) + 's' : 'N/A'}`);
        return;
      }
      
      // Si el proceso falló
      if (process.status === 'failed') {
        clearInterval(checkInterval);
        console.log('\n\n❌ ¡PROCESO FALLIDO!');
        console.log(`🚨 Error: ${process.error}`);
        return;
      }
      
      // Timeout
      if (checkCount >= maxChecks) {
        clearInterval(checkInterval);
        console.log('\n\n⏰ TIMEOUT: El proceso tomó demasiado tiempo');
        return;
      }
      
    } catch (error) {
      clearInterval(checkInterval);
      console.log('\n\n❌ Error de monitoreo:', error.message);
      if (error.response?.status === 404) {
        console.log('💡 El proceso ya no existe - probablemente completó o falló');
      }
      return;
    }
  }, 2000); // Chequear cada 2 segundos
}

// Iniciar un nuevo proceso y monitorearlo
async function startAndMonitor() {
  console.log('🚀 Iniciando nuevo proceso de traducción...');
  
  try {
    // Iniciar proceso
    const startResponse = await axios.post(
      'http://localhost:3000/api/video/process',
      new URLSearchParams({
        filename: 'video-1766164858955-42302974.mp4',
        targetLanguage: 'es',
        sourceLanguage: 'auto',
        enableTranslation: 'true',
        enableDubbing: 'true'
      }),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        }
      }
    );
    
    const processInfo = startResponse.data;
    console.log(`✅ Proceso iniciado: ${processInfo.processId}`);
    
    // Iniciar monitoreo
    await monitorProcess(processInfo.processId);
    
  } catch (error) {
    console.error('❌ Error iniciando proceso:', error.message);
  }
}

// Ejecutar
startAndMonitor();