'use client';

import { useMemo } from 'react';

/**
 * Mapea un caracter al dedo correspondiente.
 * Mano izquierda: L5 (meñique), L4 (anular), L3 (medio), L2 (índice), L1 (pulgar)
 * Mano derecha: R1 (pulgar), R2 (índice), R3 (medio), R4 (anular), R5 (meñique)
 */
function getActiveFinger(char) {
  if (!char) return null;
  if (char === ' ' || char === 'Spacebar') return 'SPACE';
  
  const c = char.toLowerCase();
  
  // Mano Izquierda
  if ('1qazª!|qaz'.includes(c) || ['Tab', 'CapsLock', 'Shift', 'Control', 'Q', 'A', 'Z'].includes(char)) return 'L5';
  if ('2wsx"\"@wsx'.includes(c) || ['W', 'S', 'X'].includes(char)) return 'L4';
  if ('3edc#$esd'.includes(c) || ['E', 'D', 'C'].includes(char)) return 'L3';
  if ('45rtfgbv$%rtfgbv'.includes(c) || ['R', 'T', 'F', 'G', 'B', 'V'].includes(char)) return 'L2';
  
  // Mano Derecha
  if ('67yuhjnm&/yuhjnm'.includes(c) || ['Y', 'U', 'H', 'J', 'N', 'M'].includes(char)) return 'R2';
  if ('8ik,(*ik<'.includes(c) || ['I', 'K', ',', '<'].includes(char)) return 'R3';
  if ('9ol.))ol>'.includes(c) || ['O', 'L', '.', '>'].includes(char)) return 'R4';
  
  // El resto a meñique derecho (R5) - Teclas especiales, números altos, símbolos, Enter, Borrar, etc.
  return 'R5';
}

const FINGER_NAMES = {
  L5: 'Meñique Izquierdo',
  L4: 'Anular Izquierdo',
  L3: 'Medio Izquierdo',
  L2: 'Índice Izquierdo',
  L1: 'Pulgar Izquierdo',
  R1: 'Pulgar Derecho',
  R2: 'Índice Derecho',
  R3: 'Medio Derecho',
  R4: 'Anular Derecho',
  R5: 'Meñique Derecho',
  SPACE: 'Ambos Pulgares (Espacio)'
};

export default function FingerGuide({ nextChar }) {
  const activeFinger = useMemo(() => getActiveFinger(nextChar), [nextChar]);

  const isFingerActive = (fingerId) => {
    if (activeFinger === 'SPACE' && (fingerId === 'L1' || fingerId === 'R1')) return true;
    return activeFinger === fingerId;
  };

  return (
    <div className="w-full bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-6 flex flex-col items-center">
      <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4">
        Guía Visual de Dedos
      </h3>

      <div className="flex justify-between items-end gap-16 select-none w-full max-w-sm">
        {/* Mano Izquierda */}
        <div className="flex items-end gap-1.5 border-b border-white/10 pb-2 px-1 relative">
          {/* L5 Meñique */}
          <div className="flex flex-col items-center">
            <div 
              className={`w-4 rounded-t-full transition-all duration-300 ${
                isFingerActive('L5') 
                  ? 'bg-cyan-500 shadow-[0_0_15px_rgba(56,189,248,0.6)] h-10 border-cyan-400' 
                  : 'bg-white/10 h-8 border-transparent'
              } border`}
            />
            <span className={`text-[9px] mt-1.5 font-bold ${isFingerActive('L5') ? 'text-cyan-400' : 'text-slate-500'}`}>L5</span>
          </div>

          {/* L4 Anular */}
          <div className="flex flex-col items-center">
            <div 
              className={`w-4 rounded-t-full transition-all duration-300 ${
                isFingerActive('L4') 
                  ? 'bg-cyan-500 shadow-[0_0_15px_rgba(56,189,248,0.6)] h-13 border-cyan-400' 
                  : 'bg-white/10 h-11 border-transparent'
              } border`}
            />
            <span className={`text-[9px] mt-1.5 font-bold ${isFingerActive('L4') ? 'text-cyan-400' : 'text-slate-500'}`}>L4</span>
          </div>

          {/* L3 Medio */}
          <div className="flex flex-col items-center">
            <div 
              className={`w-4 rounded-t-full transition-all duration-300 ${
                isFingerActive('L3') 
                  ? 'bg-cyan-500 shadow-[0_0_15px_rgba(56,189,248,0.6)] h-15 border-cyan-400' 
                  : 'bg-white/10 h-13 border-transparent'
              } border`}
            />
            <span className={`text-[9px] mt-1.5 font-bold ${isFingerActive('L3') ? 'text-cyan-400' : 'text-slate-500'}`}>L3</span>
          </div>

          {/* L2 Índice */}
          <div className="flex flex-col items-center">
            <div 
              className={`w-4 rounded-t-full transition-all duration-300 ${
                isFingerActive('L2') 
                  ? 'bg-cyan-500 shadow-[0_0_15px_rgba(56,189,248,0.6)] h-13 border-cyan-400' 
                  : 'bg-white/10 h-11 border-transparent'
              } border`}
            />
            <span className={`text-[9px] mt-1.5 font-bold ${isFingerActive('L2') ? 'text-cyan-400' : 'text-slate-500'}`}>L2</span>
          </div>

          {/* L1 Pulgar */}
          <div className="flex flex-col items-center -rotate-12 origin-bottom">
            <div 
              className={`w-5 rounded-t-full transition-all duration-300 ${
                isFingerActive('L1') 
                  ? 'bg-cyan-500 shadow-[0_0_15px_rgba(56,189,248,0.6)] h-8 border-cyan-400' 
                  : 'bg-white/10 h-6 border-transparent'
              } border`}
            />
            <span className={`text-[9px] mt-1.5 font-bold ${isFingerActive('L1') ? 'text-cyan-400 rotate-12' : 'text-slate-500 rotate-12'}`}>L1</span>
          </div>
          
          <div className="absolute -top-3 left-1/2 -translate-x-1/2 text-[9px] text-slate-500 uppercase tracking-widest pointer-events-none">Izq</div>
        </div>

        {/* Mano Derecha */}
        <div className="flex items-end gap-1.5 border-b border-white/10 pb-2 px-1 relative">
          {/* R1 Pulgar */}
          <div className="flex flex-col items-center rotate-12 origin-bottom">
            <div 
              className={`w-5 rounded-t-full transition-all duration-300 ${
                isFingerActive('R1') 
                  ? 'bg-cyan-500 shadow-[0_0_15px_rgba(56,189,248,0.6)] h-8 border-cyan-400' 
                  : 'bg-white/10 h-6 border-transparent'
              } border`}
            />
            <span className={`text-[9px] mt-1.5 font-bold ${isFingerActive('R1') ? 'text-cyan-400 -rotate-12' : 'text-slate-500 -rotate-12'}`}>R1</span>
          </div>

          {/* R2 Índice */}
          <div className="flex flex-col items-center">
            <div 
              className={`w-4 rounded-t-full transition-all duration-300 ${
                isFingerActive('R2') 
                  ? 'bg-cyan-500 shadow-[0_0_15px_rgba(56,189,248,0.6)] h-13 border-cyan-400' 
                  : 'bg-white/10 h-11 border-transparent'
              } border`}
            />
            <span className={`text-[9px] mt-1.5 font-bold ${isFingerActive('R2') ? 'text-cyan-400' : 'text-slate-500'}`}>R2</span>
          </div>

          {/* R3 Medio */}
          <div className="flex flex-col items-center">
            <div 
              className={`w-4 rounded-t-full transition-all duration-300 ${
                isFingerActive('R3') 
                  ? 'bg-cyan-500 shadow-[0_0_15px_rgba(56,189,248,0.6)] h-15 border-cyan-400' 
                  : 'bg-white/10 h-13 border-transparent'
              } border`}
            />
            <span className={`text-[9px] mt-1.5 font-bold ${isFingerActive('R3') ? 'text-cyan-400' : 'text-slate-500'}`}>R3</span>
          </div>

          {/* R4 Anular */}
          <div className="flex flex-col items-center">
            <div 
              className={`w-4 rounded-t-full transition-all duration-300 ${
                isFingerActive('R4') 
                  ? 'bg-cyan-500 shadow-[0_0_15px_rgba(56,189,248,0.6)] h-13 border-cyan-400' 
                  : 'bg-white/10 h-11 border-transparent'
              } border`}
            />
            <span className={`text-[9px] mt-1.5 font-bold ${isFingerActive('R4') ? 'text-cyan-400' : 'text-slate-500'}`}>R4</span>
          </div>

          {/* R5 Meñique */}
          <div className="flex flex-col items-center">
            <div 
              className={`w-4 rounded-t-full transition-all duration-300 ${
                isFingerActive('R5') 
                  ? 'bg-cyan-500 shadow-[0_0_15px_rgba(56,189,248,0.6)] h-10 border-cyan-400' 
                  : 'bg-white/10 h-8 border-transparent'
              } border`}
            />
            <span className={`text-[9px] mt-1.5 font-bold ${isFingerActive('R5') ? 'text-cyan-400' : 'text-slate-500'}`}>R5</span>
          </div>
          
          <div className="absolute -top-3 left-1/2 -translate-x-1/2 text-[9px] text-slate-500 uppercase tracking-widest pointer-events-none">Der</div>
        </div>
      </div>

      {nextChar && (
        <div className="mt-5 text-xs text-center border-t border-white/5 pt-3 w-full">
          <div className="text-slate-400 font-medium">
            Próxima tecla: <span className="font-mono bg-white/15 px-2 py-0.5 rounded text-white text-sm font-semibold">{nextChar === ' ' ? 'Espacio' : nextChar === '\n' ? 'Enter ↵' : nextChar}</span>
          </div>
          <div className="text-cyan-400 font-semibold mt-1 animate-pulse text-[11px]">
            {FINGER_NAMES[activeFinger] || 'Presione cualquier tecla'}
          </div>
        </div>
      )}
    </div>
  );
}
