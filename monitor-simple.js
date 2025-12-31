import axios from 'axios';

async function checkProcess() {
  try {
    // Iniciar proceso simple
    const startResponse = await axios.post(
      'http://localhost:3000/api/video/process',
      new URLSearchParams({
        filename: 'video-1766164858955-42302974.mp4',
        targetLanguage: 'es',
        sourceLanguage: 'auto',
        enableTranslation: 'true',
        enableDubbing: 'false'  // Deshabilitar para enfocarse en traducción
      }),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
      }
    );
    
    const processId = startResponse.data.processId;
    console.log(`🚀 Proceso iniciado: ${processId}`);
    
    // Monitorear con más detalles
    let lastProgress = 0;
    
    const monitor = async () => {
      try {
        const statusResponse = await axios.get(`http://localhost:3000/api/video/status/${processId}`);
        const process = statusResponse.data;
        
        console.log(`\n⏱️ ${new Date().toLocaleTimeString()} - Estado: ${process.status} (${process.progress}%)`);
        
        // Mostrar logs del servidor directamente si hay errores
        if (process.error) {
          console.log(`🚨 Error: ${process.error}`);
        }
        
        if (process.status === 'completed') {
          console.log('🎉 ¡COMPLETADO!');
          console.log('📊 Resultados:');
          console.log(`📹 Video: ${process.result?.videoPath?.split('\\').pop() || 'N/A'}`);
          console.log(`📝 Transcripción: ${process.result?.transcriptPath?.split('\\').pop() || 'N/A'}`);
          console.log(`🌍 Traducción: ${process.result?.originalText ? process.result.originalText.substring(0, 100) + '...' : 'N/A'}`);
          console.log(`🔤 Texto traducido: ${process.result?.translatedText ? process.result.translatedText.substring(0, 100) + '...' : 'N/A'}`);
          return;
        }
        
        if (process.status === 'failed') {
          console.log(`❌ FALLIDO: ${process.error}`);
          return;
        }
        
        if (process.progress !== lastProgress) {
          console.log(`📈 Progreso actualizado: ${lastProgress}% → ${process.progress}%`);
          lastProgress = process.progress;
        }
        
        // Continuar monitoreo
        setTimeout(monitor, 3000);
        
      } catch (error) {
        console.log(`❌ Error monitoreando: ${error.message}`);
        if (error.response?.status === 404) {
          console.log('💡 Proceso ya no existe');
        }
      }
    };
    
    // Iniciar monitoreo
    setTimeout(monitor, 2000);
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

checkProcess();