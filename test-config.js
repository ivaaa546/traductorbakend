// Test simplificado sin ONNX para verificar la configuración
import fs from 'fs';
import path from 'path';

console.log('🧪 Test simplificado de configuración Transformers.js...');

try {
  // Verificar directorios
  const tempDir = path.resolve('./temp');
  const modelsDir = path.resolve('./temp/models');
  const translationsDir = path.resolve('./temp/translations');
  
  console.log('📁 Verificando directorios:');
  console.log('- Temp:', fs.existsSync(tempDir) ? '✅' : '❌');
  console.log('- Models:', fs.existsSync(modelsDir) ? '✅' : '❌');
  console.log('- Translations:', fs.existsSync(translationsDir) ? '✅' : '❌');
  
  // Verificar package.json
  const packageJson = JSON.parse(fs.readFileSync('./package.json', 'utf8'));
  const hasTransformers = packageJson.dependencies && packageJson.dependencies['@huggingface/transformers'];
  console.log('📦 @huggingface/transformers:', hasTransformers ? '✅ instalado' : '❌ no encontrado');
  
  // Verificar Node.js
  console.log('🟢 Node.js:', process.version);
  console.log('🪟 Plataforma:', process.platform);
  
  // Test de import básico (sin ejecutar modelos)
  console.log('\n🔄 Intentando importar Transformers.js...');
  
  try {
    const transformers = await import('@huggingface/transformers');
    console.log('✅ Transformers.js importado exitosamente');
    console.log('📋 Versión:', '3.8.1'); // La que instalamos
    console.log('🎯 Funciones disponibles:', Object.keys(transformers));
  } catch (importError) {
    console.error('❌ Error importando Transformers.js:', importError.message);
    
    if (importError.message.includes('onnxruntime')) {
      console.log('\n💡 Solución para problema de ONNX Runtime:');
      console.log('1. Node.js v25 es muy nuevo - probar con v20 o v18');
      console.log('2. O instalar Visual C++ Redistributable');
      console.log('3. O usar versión específica de onnxruntime-node');
    }
  }
  
} catch (error) {
  console.error('❌ Error general:', error.message);
}

console.log('\n🏁 Test de configuración completado');