import { TransformersTranslationService } from './src/services/transformersTranslationService.js';

// Test básico de traducción
async function testTranslation() {
  console.log('🧪 Test básico de traducción con Transformers.js...');
  
  try {
    // Verificar disponibilidad del servicio
    console.log('📋 Verificando disponibilidad...');
    const availability = await TransformersTranslationService.checkServiceAvailability();
    console.log('Disponibilidad:', availability);
    
    if (!availability.available) {
      console.error('❌ Servicio no disponible:', availability.error);
      return;
    }
    
    // Test de traducción simple
    console.log('\n🌍 Test de traducción inglés → español...');
    const result = await TransformersTranslationService.translate(
      'Hello world, how are you today?',
      'en',
      'es'
    );
    
    console.log('\n📊 Resultado:');
    console.log('Original:', result.originalText);
    console.log('Traducción:', result.translatedText);
    console.log('Modelo:', result.model);
    console.log('Success:', result.success);
    
    if (result.success) {
      console.log('✅ Test de traducción exitoso!');
    } else {
      console.error('❌ Test fallido:', result.error);
    }
    
  } catch (error) {
    console.error('❌ Error en test:', error.message);
  }
}

// Ejecutar test
testTranslation().then(() => {
  console.log('\n🏁 Test completado');
  process.exit(0);
}).catch(error => {
  console.error('❌ Error fatal:', error);
  process.exit(1);
});