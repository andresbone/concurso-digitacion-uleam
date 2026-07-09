'use client';

import { useRef, useEffect } from 'react';
import { useTypingTest } from '../hooks/useTypingTest';
import CountdownTimer from './CountdownTimer';
import FingerGuide from './FingerGuide';
import { calculateMetrics } from '../lib/scoring';

/**
 * Componente principal del test de digitación ULEAM.
 * Contiene el área de texto con resaltado de sintaxis, temporizador, 
 * guía de dedos y protecciones anti-trampas.
 * 
 * @param {object} props
 * @param {string} props.text - Texto a escribir.
 * @param {number} props.durationSeconds - Duración de la ronda (en segundos).
 * @param {function} props.onComplete - Retorna las métricas finales al terminar la prueba.
 */
export default function TypingTest({ text, durationSeconds, onComplete, onDisqualify }) {
  const {
    currentIndex,
    typedText,
    isStarted,
    isCompleted,
    keystrokeLog,
    flags,
    timeLeft,
    handleInput,
    addFlag,
    completeTest
  } = useTypingTest(text, durationSeconds);

  // Monitorear banderas para descalificación inmediata por inyección masiva
  useEffect(() => {
    if (flags.includes('mass_insertion') && onDisqualify) {
      onDisqualify('mass_insertion');
    }
  }, [flags, onDisqualify]);

  const inputRef = useRef(null);
  const textContainerRef = useRef(null);
  const activeCharRef = useRef(null);

  // Asegurar el enfoque en el input al cargar y al hacer clic en el contenedor
  useEffect(() => {
    focusInput();
  }, [isCompleted]);

  // Hacer scroll automático hacia el caracter activo
  useEffect(() => {
    if (activeCharRef.current) {
      activeCharRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'nearest'
      });
    }
  }, [currentIndex]);

  const focusInput = () => {
    if (inputRef.current && !isCompleted) {
      inputRef.current.focus();
    }
  };

  // Prevenir eventos de copia, corte y pegado y descalificar de inmediato
  const handleCopyCutPaste = (e) => {
    e.preventDefault();
    if (onDisqualify) {
      onDisqualify('paste_attempt');
    }
  };

  // Prevenir comandos de teclado de copiar/pegar y descalificar de inmediato
  const handleKeyDown = (e) => {
    const key = e.key.toLowerCase();
    if (e.ctrlKey && (key === 'v' || key === 'c' || key === 'x')) {
      e.preventDefault();
      if (onDisqualify) {
        onDisqualify('paste_attempt');
      }
    }
  };

  // Manejar el final de la prueba cuando se agota el tiempo
  useEffect(() => {
    if (timeLeft === 0 && isStarted && !isCompleted) {
      handleTestFinished();
    }
  }, [timeLeft, isStarted, isCompleted]);

  // Manejar finalización y cálculo de métricas
  const handleTestFinished = () => {
    const elapsedSeconds = durationSeconds - timeLeft;
    
    // Contar caracteres correctos
    let correctCount = 0;
    for (let i = 0; i < typedText.length; i++) {
      if (typedText[i] === text[i]) {
        correctCount++;
      }
    }

    const metrics = calculateMetrics(correctCount, typedText.length, elapsedSeconds);
    
    onComplete({
      ...metrics,
      keystrokeLog,
      flags,
      completed: true
    });
  };

  // Interceptar si se termina de escribir de forma manual
  useEffect(() => {
    if (isCompleted && isStarted) {
      handleTestFinished();
    }
  }, [isCompleted]);

  // Calcular métricas en tiempo real para visualización
  const currentMetrics = (() => {
    const elapsedSeconds = isStarted ? durationSeconds - timeLeft : 0;
    let correctCount = 0;
    for (let i = 0; i < typedText.length; i++) {
      if (typedText[i] === text[i]) {
        correctCount++;
      }
    }
    return calculateMetrics(correctCount, typedText.length, elapsedSeconds || 1);
  })();

  const nextChar = text ? text[currentIndex] : null;

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      
      {/* Barra Superior con Información y Temporizador */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
        {/* Estadísticas en tiempo real */}
        <div className="flex gap-4 md:col-span-2">
          <div className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 flex items-center gap-3">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">PPM</span>
            <span className="text-lg font-mono font-extrabold text-cyan-400">{currentMetrics.wpm}</span>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 flex items-center gap-3">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Precisión</span>
            <span className="text-lg font-mono font-extrabold text-teal-400">{currentMetrics.accuracy}%</span>
          </div>
          {flags.length > 0 && (
            <div className="bg-red-500/10 border border-red-500/25 rounded-xl px-4 py-2 flex items-center gap-2 text-red-400 font-bold text-xs animate-pulse">
              ⚠️ Alerta Trampa
            </div>
          )}
        </div>

        {/* Temporizador */}
        <div className="bg-white/5 border border-white/10 rounded-xl p-3">
          <CountdownTimer timeLeft={timeLeft} totalDuration={durationSeconds} />
        </div>
      </div>

      {/* Caja de Texto del Concurso */}
      <div 
        onClick={focusInput}
        onContextMenu={(e) => e.preventDefault()}
        onCopy={handleCopyCutPaste}
        onCut={handleCopyCutPaste}
        onPaste={handleCopyCutPaste}
        className={`relative h-64 bg-slate-900/40 backdrop-blur-md border rounded-2xl p-6 overflow-hidden transition-all duration-300 cursor-text select-none ${
          isStarted && !isCompleted ? 'border-cyan-500/50 shadow-lg shadow-cyan-500/5' : 'border-white/10'
        }`}
      >
        {/* Indicador de Foco Perdido */}
        {isStarted && !isCompleted && typeof window !== 'undefined' && document.activeElement !== inputRef.current && (
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm z-10 flex flex-col items-center justify-center text-center">
            <p className="text-red-400 font-bold mb-2 animate-bounce">⚠️ CLIC AQUÍ PARA REENFOCAR Y CONTINUAR ⚠️</p>
            <p className="text-slate-400 text-xs">La prueba está en ejecución, mantén el foco en la pantalla.</p>
          </div>
        )}

        {/* Contenedor del texto visual */}
        <div 
          ref={textContainerRef}
          draggable="false"
          className="w-full h-full overflow-y-auto font-mono text-xl leading-relaxed tracking-wide text-slate-400 pr-2 select-none whitespace-pre-wrap align-middle"
        >
          {text.split('').map((char, index) => {
            let className = 'transition-all duration-150';
            let isCurrent = index === currentIndex;
            
            if (index < currentIndex) {
              // Caracter escrito
              const isCorrect = typedText[index] === char;
              className += isCorrect 
                ? ' bg-emerald-600/30 text-emerald-400 border-b border-emerald-500/20' 
                : ' bg-red-500/30 text-red-400 border-b border-red-500/20 font-bold';
            } else if (isCurrent) {
              // Cursor actual
              className += ' underline decoration-cyan-400 decoration-2 underline-offset-4 bg-cyan-500/20 text-white font-bold';
            } else {
              // Caracter por escribir
              className += ' text-slate-400';
            }

            return (
              <span 
                key={index} 
                ref={isCurrent ? activeCharRef : null}
                className={className}
              >
                {char === '\n' ? '↵\n' : char}
              </span>
            );
          })}
        </div>

        {/* Input invisible que captura las pulsaciones del teclado */}
        <textarea
          ref={inputRef}
          value={typedText}
          onChange={(e) => handleInput(e.target.value)}
          onKeyDown={handleKeyDown}
          className="absolute opacity-0 pointer-events-none w-0 h-0"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck="false"
          disabled={isCompleted}
        />
      </div>

      {/* Guía de Dedos e Instrucciones */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2">
          <FingerGuide nextChar={nextChar} />
        </div>
        
        {/* Caja de Ayuda rápida */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-5 flex flex-col justify-center text-xs text-slate-400 space-y-3 leading-relaxed">
          <h4 className="font-semibold text-slate-300 uppercase tracking-wider text-[10px]">Indicaciones del Concurso</h4>
          <ul className="list-disc pl-4 space-y-1.5">
            <li>Empieza a escribir para activar el temporizador de forma automática.</li>
            <li>Si te equivocas, puedes borrar con <kbd className="bg-white/10 px-1 py-0.5 rounded text-white font-mono">Backspace</kbd>.</li>
            <li>El salto de línea se indica mediante el símbolo <span className="text-cyan-400 font-bold">↵</span>, presione <kbd className="bg-white/10 px-1 py-0.5 rounded text-white font-mono">Enter</kbd> para avanzar.</li>
            <li>No intentes copiar, pegar o cambiar de pestaña; el sistema detectará cualquier anomalía.</li>
          </ul>
        </div>
      </div>

    </div>
  );
}
