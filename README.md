# 🎬 Doblador de Videos con IA — Pipeline Automatizado de Traducción y Doblaje

Backend desarrollado en **Node.js y Express** que traduce y dobla videos de un idioma a otro de manera 100% autónoma. El sistema extrae la pista de audio, la transcribe, traduce el contenido y genera una nueva voz neuronal sincronizada con el video original.

---

## ⚙️ Flujo de Procesamiento (Pipeline)

1. 🎵 **Extracción de Audio:** Procesamiento del video original mediante **FFmpeg**.
2. 📝 **Transcripción (Speech-to-Text):** Reconocimiento de voz y marcas de tiempo con **OpenAI Whisper**.
3. 🌐 **Traducción Híbrida:** Traducción del guion utilizando motores en la nube o modelos locales con **Transformers.js (HuggingFace)**.
4. 🗣️ **Síntesis de Voz (Text-to-Speech) y Sincronización:** Generación del nuevo doblaje con IA neuronal y ensamblaje final del video con FFmpeg.

---

## 🛠️ Stack Tecnológico

- **Backend:** Node.js, Express
- **Procesamiento Multimedia:** FFmpeg
- **IA & NLP:** OpenAI Whisper, HuggingFace (`@xenova/transformers`)

---

## 🚀 Instalación y Uso Local

1. **Requisitos previos:**
   Tener instalado **Node.js** y **FFmpeg** en el sistema.

2. **Clonar el repositorio:**
   ```bash
   git clone https://github.com/ivaaa546/traductorbakend.git
   cd traductorbakend
   ```

3. **Instalar dependencias:**
   ```bash
   npm install
   ```

4. **Iniciar el servidor:**
   ```bash
   npm start
   ```
