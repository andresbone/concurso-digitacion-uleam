'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useCompetition } from '../../hooks/useCompetition';
import { supabase } from '../../lib/supabase';
import TypingTest from '../../components/TypingTest';
import ResultsScreen from '../../components/ResultsScreen';

export default function ConcursoPage() {
  const { participant, currentRound, updateRound, loading, checkQualification, logout } = useCompetition();
  const router = useRouter();

  // Estados locales del flujo
  const [status, setStatus] = useState('ready'); // ready -> testing -> results -> checking_final -> qualified_status -> ranking
  const [activeSession, setActiveSession] = useState(null);
  const [activeText, setActiveText] = useState(null);
  const [isQualified, setIsQualified] = useState(false);
  const [rankingData, setRankingData] = useState([]);
  const [dbLoading, setDbLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Tiempos oficiales del concurso (en segundos)
  const TIMES = {
    classification_1: 180, // 3 minutos
    classification_2: 180, // 3 minutos
    final: 300,            // 5 minutos
  };

  // Redirigir a login si no hay participante activo
  useEffect(() => {
    if (!loading && !participant) {
      router.push('/');
    }
  }, [participant, loading, router]);

  // Cargar Ranking en tiempo real cuando corresponda
  const loadLeaderboard = useCallback(async () => {
    setDbLoading(true);
    try {
      // 1. Obtener todas las sesiones validadas y completadas
      const { data: sessions, error } = await supabase
        .from('test_sessions')
        .select(`
          id,
          round,
          score,
          wpm,
          accuracy,
          validated,
          participants (
            nickname
          )
        `)
        .eq('completed', true)
        .eq('validated', true);

      if (error) throw error;

      // 2. Agrupar puntuaciones por apodo
      const leaderboardMap = {};
      sessions.forEach((s) => {
        const nick = s.participants?.nickname || 'Anónimo';
        if (!leaderboardMap[nick]) {
          leaderboardMap[nick] = {
            nickname: nick,
            bestClassification: 0,
            finalScore: null,
            wpmClass: 0,
            accuracyClass: 0,
            wpmFinal: null,
            accuracyFinal: null,
          };
        }

        const scoreVal = parseFloat(s.score);
        if (s.round === 'final') {
          leaderboardMap[nick].finalScore = scoreVal;
          leaderboardMap[nick].wpmFinal = parseFloat(s.wpm);
          leaderboardMap[nick].accuracyFinal = parseFloat(s.accuracy);
        } else {
          // Tomar el mejor score clasificatorio
          if (scoreVal > leaderboardMap[nick].bestClassification) {
            leaderboardMap[nick].bestClassification = scoreVal;
            leaderboardMap[nick].wpmClass = parseFloat(s.wpm);
            leaderboardMap[nick].accuracyClass = parseFloat(s.accuracy);
          }
        }
      });

      // 3. Ordenar: primero los finalistas por puntaje de final, luego el resto por clasificatoria
      const sortedLeaderboard = Object.values(leaderboardMap).sort((a, b) => {
        // Si ambos jugaron la final
        if (a.finalScore !== null && b.finalScore !== null) {
          return b.finalScore - a.finalScore;
        }
        // Si a jugó la final pero b no
        if (a.finalScore !== null) return -1;
        // Si b jugó la final pero a no
        if (b.finalScore !== null) return 1;
        // Si ninguno jugó la final, ordenar por clasificatoria
        return b.bestClassification - a.bestClassification;
      });

      setRankingData(sortedLeaderboard);
    } catch (err) {
      console.error('Error al cargar la tabla de clasificación:', err);
      setErrorMsg('No se pudo cargar la tabla de clasificación.');
    } finally {
      setDbLoading(false);
    }
  }, []);

  // Escuchar cambio a estado de ranking para cargar tabla
  useEffect(() => {
    if (status === 'ranking' || currentRound === 'ranking') {
      loadLeaderboard();
    }
  }, [status, currentRound, loadLeaderboard]);

  // Cargar texto de Supabase e iniciar prueba
  const startTest = async () => {
    if (!participant) return;
    setDbLoading(true);
    setErrorMsg('');
    try {
      const isFinalRound = currentRound === 'final';
      const textType = isFinalRound ? 'final' : 'classification';

      // 1. Obtener textos del tipo correspondiente
      const { data: texts, error: textError } = await supabase
        .from('texts')
        .select('*')
        .eq('type', textType);

      if (textError) throw textError;

      if (!texts || texts.length === 0) {
        throw new Error(`No hay textos cargados para la ronda de tipo: ${textType}`);
      }

      // Seleccionar un texto aleatorio
      const selectedText = texts[Math.floor(Math.random() * texts.length)];
      setActiveText(selectedText);

      // 2. Crear registro de la sesión de prueba en Supabase
      const { data: session, error: sessionError } = await supabase
        .from('test_sessions')
        .insert([
          {
            participant_id: participant.id,
            text_id: selectedText.id,
            round: currentRound,
            completed: false,
            validated: false,
            wpm: 0,
            accuracy: 0,
            score: 0,
          },
        ])
        .select()
        .single();

      if (sessionError) throw sessionError;

      setActiveSession(session);
      setStatus('testing');
    } catch (err) {
      console.error('Error al iniciar la prueba:', err);
      setErrorMsg(err.message || 'Error de conexión al iniciar la prueba.');
    } finally {
      setDbLoading(false);
    }
  };

  // Guardar resultados de prueba finalizada
  const handleTestComplete = async (metrics) => {
    if (!activeSession) return;
    setDbLoading(true);
    try {
      const { data: updated, error: updateError } = await supabase
        .from('test_sessions')
        .update({
          wpm: metrics.wpm,
          accuracy: metrics.accuracy,
          score: metrics.score,
          keystroke_log: metrics.keystrokeLog,
          flags: metrics.flags,
          completed: true,
        })
        .eq('id', activeSession.id)
        .select()
        .single();

      if (updateError) throw updateError;
      setActiveSession(updated);
      setStatus('results');
    } catch (err) {
      console.error('Error al guardar los resultados:', err);
      alert('Error crítico: No se pudieron guardar tus resultados en la base de datos.');
    } finally {
      setDbLoading(false);
    }
  };

  // Avanzar flujo al validar
  const handleResultsValidated = async () => {
    if (currentRound === 'classification_1') {
      updateRound('classification_2');
      setStatus('ready');
    } else if (currentRound === 'classification_2') {
      setStatus('checking_final');
      // Validar si el participante clasifica al TOP 4
      const qualified = await checkQualification(participant.id);
      setIsQualified(qualified);
      setStatus('qualified_status');
    } else if (currentRound === 'final') {
      updateRound('ranking');
      setStatus('ranking');
    }
  };

  // Avanzar de la pantalla de calificación a la final o al ranking
  const handleProceedFromQualification = () => {
    if (isQualified) {
      updateRound('final');
      setStatus('ready');
    } else {
      updateRound('ranking');
      setStatus('ranking');
    }
  };

  // Salir y borrar sesión
  const handleExit = () => {
    if (confirm('¿Estás seguro de que deseas salir del concurso? Se perderán las credenciales locales.')) {
      logout();
      router.push('/');
    }
  };

  // Renderizados según estado
  if (loading || (dbLoading && status === 'ready')) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-white">
        <div className="w-12 h-12 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-sm text-slate-400 font-mono tracking-wider">Cargando base de datos...</p>
      </div>
    );
  }

  return (
    <div className="flex-1 w-full max-w-5xl mx-auto px-4 py-8 flex flex-col justify-between min-h-[90vh]">
      
      {/* Barra de Navegación / Header */}
      <header className="flex justify-between items-center mb-8 border-b border-white/10 pb-4 select-none">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <span className="text-cyan-400">⚡</span> Concurso Digitación ULEAM
          </h1>
          <p className="text-xs text-slate-400">Facultad de Ciencias Informáticas</p>
        </div>
        {participant && (
          <div className="flex items-center gap-4">
            <div className="bg-white/5 border border-white/10 px-3 py-1.5 rounded-lg text-xs font-mono text-slate-300">
              Participante: <span className="text-cyan-400 font-bold">{participant.nickname}</span>
            </div>
            <button 
              onClick={handleExit}
              className="text-xs bg-red-500/10 hover:bg-red-500/20 text-red-400 px-3 py-1.5 rounded-lg border border-red-500/20 transition-all cursor-pointer"
            >
              Salir
            </button>
          </div>
        )}
      </header>

      {/* Flujo Principal */}
      <div className="flex-1 flex flex-col justify-center my-4">
        
        {errorMsg && (
          <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-4 rounded-xl text-center text-sm mb-6 animate-pulse">
            ⚠️ {errorMsg}
          </div>
        )}

        {/* Estado: Listo para iniciar la ronda */}
        {status === 'ready' && (
          <div className="max-w-xl mx-auto w-full text-center bg-white/5 border border-white/10 p-8 rounded-2xl shadow-2xl backdrop-blur-md">
            <div className="inline-block px-3 py-1 text-xs font-semibold text-cyan-400 bg-cyan-400/10 border border-cyan-400/20 rounded-full mb-4 uppercase tracking-wider">
              Ronda Activa: {currentRound === 'classification_1' ? 'Clasificatoria 1' : currentRound === 'classification_2' ? 'Clasificatoria 2' : 'Gran Final'}
            </div>
            <h2 className="text-3xl font-extrabold text-white mb-3">¿Listo para comenzar?</h2>
            <p className="text-slate-400 text-sm mb-6 leading-relaxed">
              {currentRound === 'classification_1' && 'Esta es tu primera oportunidad. Tienes 3 minutos para transcribir el texto con el mayor número de pulsaciones y la mejor precisión posible.'}
              {currentRound === 'classification_2' && 'Esta es tu segunda y última oportunidad clasificatoria. Tu mejor puntuación de ambas clasificatorias determinará si avanzas a la final.'}
              {currentRound === 'final' && '¡Felicidades! Has clasificado. Esta prueba dura 5 minutos y el puntaje obtenido determinará al ganador absoluto del concurso.'}
            </p>
            <button
              onClick={startTest}
              className="px-8 py-4 bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-600 hover:to-cyan-600 text-white font-bold rounded-xl shadow-lg shadow-teal-500/20 transition-all duration-200 transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
            >
              Iniciar Prueba ({currentRound === 'final' ? '5 min' : '3 min'})
            </button>
          </div>
        )}

        {/* Estado: Digitando (Typing Test activo) */}
        {status === 'testing' && activeText && (
          <TypingTest
            text={activeText.content}
            durationSeconds={TIMES[currentRound] || 180}
            onComplete={handleTestComplete}
          />
        )}

        {/* Estado: Pantalla de resultados bloqueada esperando validación */}
        {status === 'results' && activeSession && (
          <ResultsScreen
            sessionId={activeSession.id}
            wpm={parseFloat(activeSession.wpm)}
            accuracy={parseFloat(activeSession.accuracy)}
            score={parseFloat(activeSession.score)}
            flags={activeSession.flags}
            onContinue={handleResultsValidated}
          />
        )}

        {/* Estado: Cargando validación de la gran final */}
        {status === 'checking_final' && (
          <div className="text-center text-white py-12">
            <div className="w-12 h-12 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <h3 className="text-lg font-bold">Verificando clasificación a la Final...</h3>
            <p className="text-xs text-slate-400 mt-1">Comparando puntajes con el resto de participantes.</p>
          </div>
        )}

        {/* Estado: Pantalla informativa sobre estado de clasificación */}
        {status === 'qualified_status' && (
          <div className="max-w-xl mx-auto w-full text-center bg-white/5 border border-white/10 p-8 rounded-2xl shadow-2xl backdrop-blur-md">
            {isQualified ? (
              <>
                <div className="w-20 h-20 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-full flex items-center justify-center mx-auto mb-6 text-4xl">
                  🏆
                </div>
                <h2 className="text-3xl font-extrabold text-white mb-2">¡Clasificado a la Final!</h2>
                <p className="text-slate-400 text-sm mb-6 leading-relaxed">
                  Has quedado en el <strong>TOP 4</strong> (o empatado en el límite) de los mejores puntajes clasificatorios. Prepárate para la ronda decisiva.
                </p>
                <button
                  onClick={handleProceedFromQualification}
                  className="px-8 py-4 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-bold rounded-xl shadow-lg transition-all duration-200 transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
                >
                  Ir a la Ronda Final
                </button>
              </>
            ) : (
              <>
                <div className="w-20 h-20 bg-slate-500/20 text-slate-400 border border-slate-500/30 rounded-full flex items-center justify-center mx-auto mb-6 text-4xl">
                  👏
                </div>
                <h2 className="text-3xl font-extrabold text-white mb-2">Gracias por Participar</h2>
                <p className="text-slate-400 text-sm mb-6 leading-relaxed">
                  Lamentablemente no clasificaste dentro del Top 4 de esta edición. Tu esfuerzo ha sido grandioso. Puedes ver la tabla general a continuación.
                </p>
                <button
                  onClick={handleProceedFromQualification}
                  className="px-8 py-4 bg-white/10 hover:bg-white/15 text-white font-bold rounded-xl transition-all duration-200 cursor-pointer border border-white/10"
                >
                  Ver Ranking General
                </button>
              </>
            )}
          </div>
        )}

        {/* Estado: Visualización de Ranking en tiempo real */}
        {(status === 'ranking' || currentRound === 'ranking') && (
          <div className="w-full bg-white/5 border border-white/10 p-6 rounded-2xl shadow-2xl backdrop-blur-md">
            <div className="flex justify-between items-center mb-6 border-b border-white/5 pb-4">
              <div>
                <h2 className="text-2xl font-extrabold text-white">Tabla de Líderes (Ranking ULEAM)</h2>
                <p className="text-xs text-slate-400 mt-1">Puntuaciones oficiales en tiempo real validadas por los jueces.</p>
              </div>
              <button
                onClick={loadLeaderboard}
                disabled={dbLoading}
                className="px-3.5 py-2 bg-white/10 hover:bg-white/15 text-slate-300 hover:text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border border-white/5"
              >
                🔄 Actualizar
              </button>
            </div>

            {dbLoading && rankingData.length === 0 ? (
              <div className="text-center py-12">
                <div className="w-8 h-8 border-3 border-cyan-400 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
                <p className="text-xs text-slate-400 font-mono">Obteniendo ranking...</p>
              </div>
            ) : rankingData.length === 0 ? (
              <div className="text-center py-12 text-slate-500 text-sm font-medium">
                Aún no hay puntuaciones validadas por los jueces para mostrar.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/15 text-[10px] uppercase font-bold tracking-wider text-slate-400">
                      <th className="py-3 px-4">Puesto</th>
                      <th className="py-3 px-4">Participante</th>
                      <th className="py-3 px-4 text-center">Clasificatoria (Mejor)</th>
                      <th className="py-3 px-4 text-center">Final</th>
                      <th className="py-3 px-4 text-right">Estatus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-sm font-mono">
                    {rankingData.map((row, index) => {
                      const isPodium = index < 3;
                      const podiumColors = ['text-yellow-400 font-bold', 'text-slate-300 font-bold', 'text-amber-600 font-bold'];
                      const isFinalist = row.finalScore !== null;
                      
                      return (
                        <tr 
                          key={index} 
                          className={`hover:bg-white/[0.02] transition-colors ${
                            row.nickname === participant?.nickname ? 'bg-cyan-500/10' : ''
                          }`}
                        >
                          <td className="py-4 px-4 font-bold">
                            <span className={isPodium ? podiumColors[index] : 'text-slate-400'}>
                              #{index + 1}
                            </span>
                          </td>
                          <td className="py-4 px-4 font-sans font-bold text-white">
                            {row.nickname} {row.nickname === participant?.nickname && '(Tú)'}
                          </td>
                          <td className="py-4 px-4 text-center">
                            <div className="text-slate-200 font-bold">{row.bestClassification.toFixed(2)}</div>
                            <div className="text-[10px] text-slate-500">{row.wpmClass} PPM | {row.accuracyClass}%</div>
                          </td>
                          <td className="py-4 px-4 text-center">
                            {isFinalist ? (
                              <>
                                <div className="text-cyan-400 font-bold">{row.finalScore.toFixed(2)}</div>
                                <div className="text-[10px] text-cyan-400/60">{row.wpmFinal} PPM | {row.accuracyFinal}%</div>
                              </>
                            ) : (
                              <span className="text-slate-600 text-xs">—</span>
                            )}
                          </td>
                          <td className="py-4 px-4 text-right">
                            {isFinalist ? (
                              <span className="px-2 py-0.5 bg-cyan-400/10 border border-cyan-400/20 text-cyan-400 text-[10px] font-bold rounded">
                                Finalista
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-slate-500/10 border border-slate-500/20 text-slate-400 text-[10px] rounded">
                                Clasificación
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

      </div>

      {/* Footer */}
      <footer className="text-center text-[10px] text-slate-500 mt-8 border-t border-white/5 pt-4 select-none">
        FACCI - ULEAM 2026. Todos los derechos reservados.
      </footer>

    </div>
  );
}
