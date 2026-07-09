'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';

/**
 * Pantalla de bloqueo de resultados que requiere validación por un supervisor/juez.
 * 
 * @param {object} props
 * @param {string} props.sessionId - ID de la sesión de test en Supabase.
 * @param {number} props.wpm - Palabras por minuto (PPM).
 * @param {number} props.accuracy - Precisión en porcentaje (%).
 * @param {number} props.score - Puntuación final.
 * @param {Array<string>} props.flags - Banderas de alerta acumuladas (anti-trampas).
 * @param {function} props.onContinue - Callback para avanzar a la siguiente etapa tras la validación.
 */
export default function ResultsScreen({ sessionId, wpm, accuracy, score, accumulatedScore = null, flags = [], onContinue }) {
  const [isUnlocked, setIsUnlocked] = useState(flags.length === 0);
  const [showPasswordInput, setShowPasswordInput] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const judgePassword = process.env.NEXT_PUBLIC_JUDGE_PASSWORD || 'ULEAM2025';

  // Manejar desbloqueo exitoso
  const handleUnlockSuccess = useCallback(() => {
    setIsUnlocked(true);
    setShowPasswordInput(false);
    setError('');
  }, []);

  // Escuchar combinación de teclas secreta (Ctrl + Shift + J)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.ctrlKey && e.shiftKey && e.key.toUpperCase() === 'J') {
        e.preventDefault();
        console.log('Desbloqueo rápido mediante combinación de teclas Ctrl+Shift+J ejecutado.');
        handleUnlockSuccess();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleUnlockSuccess]);

  // Validar contraseña del juez
  const handlePasswordSubmit = (e) => {
    e.preventDefault();
    if (password === judgePassword) {
      handleUnlockSuccess();
    } else {
      setError('Contraseña incorrecta. Intente de nuevo.');
      setPassword('');
    }
  };

  // Validar prueba en Supabase y continuar
  const handleValidateAndContinue = async () => {
    if (!isUnlocked) return;
    setIsSubmitting(true);
    try {
      if (sessionId) {
        // Actualizar el registro del test como validado
        const { error: patchError } = await supabase
          .from('test_sessions')
          .update({ validated: true })
          .eq('id', sessionId);

        if (patchError) throw patchError;
      }
      onContinue();
    } catch (err) {
      console.error('Error al validar la sesión:', err);
      alert('Error de conexión con la base de datos al validar la prueba.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/95 backdrop-blur-xl z-50 flex items-center justify-center p-4 select-none">
      <div className="w-full max-w-2xl bg-white/5 border border-white/10 rounded-2xl p-8 shadow-2xl relative overflow-hidden transition-all duration-300">
        
        {/* Adornos de fondo */}
        <div className="absolute -top-10 -right-10 w-40 h-40 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Cabecera y Alerta Crítica */}
        <div className="text-center mb-8">
          <div className={`mx-auto w-16 h-16 rounded-full flex items-center justify-center mb-4 transition-all duration-300 ${
            isUnlocked ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-red-500/10 text-red-500 border border-red-500/20 animate-pulse'
          }`}>
            {isUnlocked ? (
              <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" />
              </svg>
            )}
          </div>
          
          
          {flags.length > 0 && !isUnlocked ? (
            <div className="mt-3 bg-red-500/20 border border-red-500/30 rounded-lg p-3 text-red-300 text-xs font-semibold animate-pulse tracking-wide uppercase">
              🚨 ADVERTENCIA: Se detectó pérdida de foco - Muestre al supervisor 🚨
            </div>
          ) : (
            <div className="mt-3 bg-emerald-500/20 border border-emerald-500/30 rounded-lg p-3 text-emerald-300 text-xs font-semibold tracking-wide uppercase">
              ¡Prueba completada con éxito!
            </div>
          )}
        </div>

        {/* Tarjetas de Estadísticas */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="bg-white/5 border border-white/5 rounded-xl p-4 text-center">
            <div className="text-2xl font-mono font-extrabold text-cyan-400">{wpm}</div>
            <div className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider mt-1">PPM (WPM)</div>
          </div>
          <div className="bg-white/5 border border-white/5 rounded-xl p-4 text-center">
            <div className="text-2xl font-mono font-extrabold text-teal-400">{accuracy}%</div>
            <div className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider mt-1">Precisión</div>
          </div>
          <div className="bg-gradient-to-br from-cyan-500/10 to-teal-500/10 border border-cyan-500/20 rounded-xl p-4 text-center">
            <div className="text-2xl font-mono font-extrabold text-white">{score}</div>
            <div className="text-[10px] text-cyan-300 font-semibold uppercase tracking-wider mt-1">Puntaje Final</div>
          </div>
        </div>

        {/* Puntaje Acumulado (Si aplica) */}
        {accumulatedScore !== null && accumulatedScore !== undefined && (
          <div className="bg-gradient-to-r from-purple-500/10 to-pink-500/10 border border-purple-500/20 rounded-xl p-4 mb-6 text-center">
            <div className="text-[10px] text-purple-300 font-bold uppercase tracking-wider">Puntaje Total</div>
            <div className="text-3xl font-mono font-extrabold text-white mt-1">{accumulatedScore.toFixed(2)}</div>
          </div>
        )}

        {/* Alertas de Trampa Encontradas */}
        {flags.length > 0 && (
          <div className="bg-amber-500/10 border border-amber-500/25 rounded-xl p-4 mb-6">
            <div className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5 mb-2">
              ⚠️ Alertas del Sistema Anti-Trampas:
            </div>
            <div className="flex flex-wrap gap-2">
              {flags.map((f, i) => (
                <span key={i} className="px-2 py-0.5 bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[10px] rounded font-mono font-bold">
                  {f === 'window_unfocused' ? 'Pérdida de Foco (Blur)' : f === 'mass_insertion' ? 'Pegado / Inserción Masiva' : f === 'paste_attempt' ? 'Intento de Pegado (Paste)' : f}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Sección de la Fórmula */}
        <div className="bg-slate-900/50 border border-white/5 rounded-xl p-4 text-xs text-slate-400 mb-8 font-mono">
          <div className="font-semibold text-slate-300 mb-1.5 uppercase tracking-wider text-[10px]">Fórmula aplicada:</div>
          <div className="bg-black/30 p-2 rounded text-center text-cyan-300 font-semibold text-sm">
            Puntuación = (PPM × 0.50) + (Precisión × 0.50)
          </div>
          <div className="mt-2 text-[10px] text-slate-500">
            * El PPM (Pulsaciones por Minuto) se calcula dividiendo la cantidad de caracteres correctos entre 5, y luego entre los minutos transcurridos.
          </div>
        </div>

        {/* Acciones de Validación y Desbloqueo */}
        <div className="flex flex-col gap-4">
          {isUnlocked ? (
            <button
              onClick={handleValidateAndContinue}
              disabled={isSubmitting}
              className="w-full py-4 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-bold rounded-xl shadow-lg shadow-emerald-500/20 transition-all duration-200 transform hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {isSubmitting ? 'Guardando...' : flags.length === 0 ? 'Continuar' : 'Validar y Continuar'}
            </button>
          ) : (
            <div className="flex flex-col items-center">
              {!showPasswordInput ? (
                <button
                  onClick={() => setShowPasswordInput(true)}
                  className="text-xs text-slate-500 hover:text-cyan-400 underline transition-colors cursor-pointer py-1"
                >
                  Desbloqueo manual del juez (Ingresar contraseña)
                </button>
              ) : (
                <form onSubmit={handlePasswordSubmit} className="w-full flex gap-2">
                  <input
                    type="password"
                    placeholder="Contraseña del juez"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="flex-1 px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 text-sm"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-cyan-600 hover:bg-cyan-700 text-white font-semibold rounded-lg text-sm transition-colors"
                  >
                    Desbloquear
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPasswordInput(false);
                      setError('');
                      setPassword('');
                    }}
                    className="px-3 py-2.5 bg-white/5 hover:bg-white/10 text-slate-400 rounded-lg text-sm transition-colors"
                  >
                    Cancelar
                  </button>
                </form>
              )}
              {error && <p className="text-red-400 text-xs mt-2 font-medium">{error}</p>}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
