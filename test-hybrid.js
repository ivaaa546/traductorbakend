// Test del servicio híbrido de traducción
import { HybridTranslationService } from './src/services/hybridTranslationService.js';

async function testHybridTranslation() {
  console.log('🧪 Test de traducción híbrida...');
  
  try {
    // Verificar disponibilidad
    console.log('📋 Verificando disponibilidad del servicio híbrido...');
    const availability = await HybridTranslationService.checkServiceAvailability();
    console.log('Disponibilidad:', availability);
    
    if (!availability.available) {
      console.error('❌ Servicio híbrido no disponible:', availability.error);
      return;
    }
    
    // Test de traducción
    console.log('\n🌍 Test de traducción inglés → español...');
    const result = await HybridTranslationService.translate(
      'Hello world, this is a test of the hybrid translation service. How are you today?',
      'en',
      'es'
    );
    
    console.log('\n📊 Resultado:');
    console.log('✅ Success:', result.success);
    console.log('📝 Original:', result.originalText);
    console.log('🌍 Traducción:', result.translatedText);
    console.log('🔧 Servicio:', result.service);
    console.log('⏱️ Timestamp:', result.timestamp);
    
    if (result.fallback) {
      console.log('⚠️ Se usó fallback:', result.message);
    }
    
    // Verificar archivo guardado
    const fs = await import('fs');
    const path = await import('path');
    const translationsDir = path.resolve('./temp/translations');
    
    if (fs.existsSync(translationsDir)) {
      const files = fs.readdirSync(translationsDir);
      console.log('\n📁 Archivos en translations/:', files.length, 'archivos');
      
      // Mostrar último archivo
      const jsonFiles = files.filter(f => f.endsWith('.json'));
      if (jsonFiles.length > 0) {
        const latestFile = jsonFiles.sort().pop();
        console.log('📄 Último archivo:', latestFile);
        
        const content = fs.readFileSync(path.join(translationsDir, latestFile), 'utf8');
        const data = JSON.parse(content);
        console.log('📋 Contenido guardado exitosamente');
      }
    }
    
  } catch (error) {
    console.error('❌ Error en test híbrido:', error.message);
  }
}

// Ejecutar test
testHybridTranslation().then(() => {
  console.log('\n🏁 Test híbrido completado');
  process.exit(0);
}).catch(error => {
  console.error('❌ Error fatal:', error);
  process.exit(1);
});