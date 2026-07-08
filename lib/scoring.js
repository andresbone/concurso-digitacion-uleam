/**
 * Calcula las métricas oficiales del concurso de digitación ULEAM.
 * 
 * Fórmulas oficiales:
 * - PPM = (caracteres_correctos / 5) / minutos_transcurridos
 * - Precisión = (caracteres_correctos / total_caracteres_escritos) * 100
 * - Puntuación Final = (PPM * 0.50) + (Precisión * 0.50)
 * 
 * @param {number} correctChars - Cantidad de caracteres escritos correctamente.
 * @param {number} typedChars - Cantidad total de caracteres escritos (incluyendo errores).
 * @param {number} timeElapsedSeconds - Tiempo transcurrido en segundos.
 * @returns {object} wpm (PPM), accuracy (Precisión %), score (Puntuación Final)
 */
export function calculateMetrics(correctChars, typedChars, timeElapsedSeconds) {
  const minutes = timeElapsedSeconds / 60;
  
  // Evitar división por cero en minutos transcurridos
  const ppm = minutes > 0 ? (correctChars / 5) / minutes : 0;
  
  // Evitar división por cero en caracteres totales escritos
  const accuracy = typedChars > 0 ? (correctChars / typedChars) * 100 : 0;
  
  // Fórmula oficial ponderada
  const score = (ppm * 0.50) + (accuracy * 0.50);
  
  return {
    wpm: parseFloat(ppm.toFixed(1)),
    accuracy: parseFloat(accuracy.toFixed(2)),
    score: parseFloat(score.toFixed(2))
  };
}
