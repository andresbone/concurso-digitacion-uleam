'use client';

/**
 * Componente de temporizador visual con barra de progreso reactiva.
 * Cambia a colores de alerta cuando queda poco tiempo.
 * 
 * @param {object} props
 * @param {number} props.timeLeft - Segundos restantes.
 * @param {number} props.totalDuration - Duración inicial total del test.
 */
export default function CountdownTimer({ timeLeft, totalDuration }) {
  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const percentage = totalDuration > 0 ? (timeLeft / totalDuration) * 100 : 0;

  const formattedTime = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

  // Clases y colores condicionales según el tiempo restante
  let strokeColor = 'bg-emerald-500 shadow-emerald-500/20';
  let textColor = 'text-white';
  
  if (timeLeft <= 15) {
    strokeColor = 'bg-red-500 shadow-red-500/30 animate-pulse';
    textColor = 'text-red-400 font-extrabold scale-110 duration-300';
  } else if (timeLeft <= 45) {
    strokeColor = 'bg-amber-500 shadow-amber-500/20';
    textColor = 'text-amber-400 font-bold';
  }

  return (
    <div className="w-full select-none">
      <div className="flex items-center justify-between mb-2 px-1">
        <div className="flex items-center gap-1.5">
          <span className="relative flex h-2 w-2">
            <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${timeLeft <= 15 ? 'bg-red-400' : 'bg-emerald-400'}`}></span>
            <span className={`relative inline-flex rounded-full h-2 w-2 ${timeLeft <= 15 ? 'bg-red-500' : 'bg-emerald-500'}`}></span>
          </span>
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Cronómetro
          </span>
        </div>
        <span className={`text-2xl font-mono transition-all duration-300 ${textColor}`}>
          {formattedTime}
        </span>
      </div>
      
      {/* Barra de progreso de tiempo restante */}
      <div className="w-full bg-white/10 rounded-full h-2.5 overflow-hidden border border-white/5 p-[1px]">
        <div
          className={`h-full rounded-full transition-all duration-1000 ease-linear shadow-sm ${strokeColor}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
