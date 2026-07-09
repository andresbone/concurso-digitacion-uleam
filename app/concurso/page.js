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
  const [status, setStatus] = useState('ready'); // ready -> testing -> results -> waiting_final -> qualified_status -> ranking
  const [activeSession, setActiveSession] = useState(null);
  const [activeText, setActiveText] = useState(null);
  const [isQualified, setIsQualified] = useState(false);
  const [rankingData, setRankingData] = useState([]);
  const [dbLoading, setDbLoading] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [class1Score, setClass1Score] = useState(0);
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

  // Descalificar y banear permanentemente al participante por intento de trampa
  const handleInstantDisqualification = useCallback(async (reason, flag) => {
    if (!participant) return;
    
    const activeSessionId = activeSession?.id || localStorage.getItem('uleam_active_session_id');
    console.warn(`Trampa detectada (${reason}). Descalificando al participante ${participant.nickname}...`);
    
    try {
      if (activeSessionId) {
        // 1. Invalidar la sesión en Supabase
        await supabase
          .from('test_sessions')
          .update({
            wpm: 0,
            accuracy: 0,
            score: 0,
            completed: true,
            flags: [flag || reason]
          })
          .eq('id', activeSessionId);
      }
      
      // 2. Banear al participante en la tabla participants de Supabase
      const { error: banError } = await supabase
        .from('participants')
        .update({ banned: true })
        .eq('id', participant.id);
        
      if (banError) {
        console.error('Error al banear participante en la base de datos:', banError);
      }
    } catch (err) {
      console.error('Error durante la invalidación de trampa:', err);
    } finally {
      // 3. Destruir estado local de sesión y redirigir
      localStorage.removeItem('uleam_active_session_id');
      logout();
      
      // Redirigir a login con un mensaje específico
      let msg = 'Has sido descalificado y suspendido del concurso por intento de trampa.';
      if (reason === 'forced_reload') {
        msg = 'Se detectó una recarga de página (F5) durante la prueba. Has sido descalificado y suspendido permanentemente del concurso.';
      } else if (reason === 'paste_attempt') {
        msg = 'Se detectó un intento de copiar/pegar o cortar texto. Has sido descalificado y suspendido permanentemente del concurso.';
      } else if (reason === 'mass_insertion') {
        msg = 'Se detectó una inyección masiva de texto (macro/automatización). Has sido descalificado y suspendido permanentemente del concurso.';
      }
      
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('uleam_ban_message', msg);
      }
      router.push('/');
    }
  }, [participant, activeSession, logout, router]);

  // Función para sincronizar backups pendientes almacenados en localStorage
  const syncPendingBackups = useCallback(async () => {
    const pendingStr = localStorage.getItem('uleam_pending_results');
    if (!pendingStr) return;

    let pending = [];
    try {
      pending = JSON.parse(pendingStr);
    } catch (e) {
      console.error('Error al parsear backups pendientes:', e);
      return;
    }

    if (pending.length === 0) return;

    console.log(`Intentando sincronizar ${pending.length} resultados pendientes...`);
    const remaining = [];

    for (const item of pending) {
      try {
        const { error } = await supabase
          .from('test_sessions')
          .update(item.metrics)
          .eq('id', item.sessionId);

        if (error) throw error;
        console.log(`Sesión ${item.sessionId} sincronizada con éxito.`);
      } catch (err) {
        console.error(`Fallo al sincronizar sesión ${item.sessionId}:`, err);
        remaining.push(item);
      }
    }

    if (remaining.length > 0) {
      localStorage.setItem('uleam_pending_results', JSON.stringify(remaining));
    } else {
      localStorage.removeItem('uleam_pending_results');
      console.log('Todos los resultados pendientes han sido sincronizados.');
      setErrorMsg('');
    }
  }, []);

  // Sincronizar automáticamente al recuperar conexión
  useEffect(() => {
    if (!participant) return;

    // Intentar sincronización inicial al cargar
    syncPendingBackups();

    const handleOnline = () => {
      console.log('Conexión de red restablecida. Sincronizando resultados pendientes...');
      syncPendingBackups();
    };

    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [participant, syncPendingBackups]);

  // Inicializar estado del participante y recuperar sesiones previas
  useEffect(() => {
    if (loading) return;
    if (!participant) {
      setIsInitializing(false);
      return;
    }

    const initializeState = async () => {
      setDbLoading(true);
      setErrorMsg('');
      try {
        const activeSessionId = localStorage.getItem('uleam_active_session_id');
        
        // 1. Detección y Penalización de Recargas (F5)
        if (activeSessionId) {
          const { data: session, error } = await supabase
            .from('test_sessions')
            .select('*')
            .eq('id', activeSessionId)
            .maybeSingle();
          if (error) throw error;
          
          if (session && !session.completed) {
            // Banear y descalificar de inmediato
            await handleInstantDisqualification('forced_reload');
            setIsInitializing(false);
            return;
          }
          localStorage.removeItem('uleam_active_session_id');
        }

        // 2. Restauración de Estado General de Sesiones
        const { data: mySessions, error: sessionFetchError } = await supabase
          .from('test_sessions')
          .select('*')
          .eq('participant_id', participant.id)
          .order('created_at', { ascending: false });

        if (sessionFetchError) throw sessionFetchError;

        if (mySessions && mySessions.length > 0) {
          const finalSession = mySessions.find((s) => s.round === 'final');
          const class2Session = mySessions.find((s) => s.round === 'classification_2');
          const class1Session = mySessions.find((s) => s.round === 'classification_1');

          if (class1Session && class1Session.completed) {
            setClass1Score(parseFloat(class1Session.score) || 0);
          }

          if (finalSession) {
            setActiveSession(finalSession);
            if (finalSession.completed) {
              updateRound('ranking');
              setStatus('ranking');
            } else {
              updateRound('final');
              setStatus('ready');
            }
          } else if (class2Session) {
            setActiveSession(class2Session);
            if (class2Session.completed) {
              updateRound('classification_2');
              setStatus('waiting_final');
            } else {
              updateRound('classification_2');
              setStatus('ready');
            }
          } else if (class1Session) {
            setActiveSession(class1Session);
            if (class1Session.completed) {
              updateRound('classification_2');
              setStatus('ready');
            } else {
              updateRound('classification_1');
              setStatus('ready');
            }
          }
        } else {
          updateRound('classification_1');
          setStatus('ready');
        }
      } catch (err) {
        console.error('Error al inicializar estado del concurso:', err);
        setErrorMsg('Error al sincronizar el estado del concurso desde el servidor.');
      } finally {
        setDbLoading(false);
        setIsInitializing(false);
      }
    };

    initializeState();
  }, [loading, participant, updateRound]);

  // Cargar Ranking en tiempo real cuando corresponda
  const loadLeaderboard = useCallback(async () => {
    setDbLoading(true);
    try {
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
          if (scoreVal > leaderboardMap[nick].bestClassification) {
            leaderboardMap[nick].bestClassification = scoreVal;
            leaderboardMap[nick].wpmClass = parseFloat(s.wpm);
            leaderboardMap[nick].accuracyClass = parseFloat(s.accuracy);
          }
        }
      });

      const sortedLeaderboard = Object.values(leaderboardMap).sort((a, b) => {
        if (a.finalScore !== null && b.finalScore !== null) {
          return b.finalScore - a.finalScore;
        }
        if (a.finalScore !== null) return -1;
        if (b.finalScore !== null) return 1;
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

  // Monitorear si el juez autoriza el ingreso a la gran final
  useEffect(() => {
    if (status !== 'waiting_final' || !participant) return;
    
    const pollFinalSession = async () => {
      try {
        // 1. Ver si tengo una sesión final creada por el juez
        const { data: myFinalSession, error: myError } = await supabase
          .from('test_sessions')
          .select('*')
          .eq('participant_id', participant.id)
          .eq('round', 'final')
          .maybeSingle();
        
        if (myError) throw myError;
        
        if (myFinalSession) {
          // ¡Clasificado!
          setActiveSession(myFinalSession);
          setIsQualified(true);
          setStatus('qualified_status');
          return;
        }
        
        // 2. Ver si ya se habilitó la final para otros (yo quedé fuera)
        const { data: finalSessions, error: allError } = await supabase
          .from('test_sessions')
          .select('id')
          .eq('round', 'final')
          .limit(1);
          
        if (allError) throw allError;
        
        if (finalSessions && finalSessions.length > 0) {
          // Se cerraron clasificaciones y no tengo sesión final -> Eliminado
          setIsQualified(false);
          setStatus('qualified_status');
        }
      } catch (err) {
        console.error('Error al verificar autorización de final:', err);
      }
    };

    pollFinalSession();
    const interval = setInterval(pollFinalSession, 4000);
    return () => clearInterval(interval);
  }, [status, participant]);

  // Cargar texto de Supabase e iniciar prueba
  const startTest = async () => {
    if (!participant) return;
    setDbLoading(true);
    setErrorMsg('');
    try {
      const isFinalRound = currentRound === 'final';
      const textType = isFinalRound ? 'final' : 'classification';

      const { data: texts, error: textError } = await supabase
        .from('texts')
        .select('*')
        .eq('type', textType);

      if (textError) throw textError;

      if (!texts || texts.length === 0) {
        throw new Error(`No hay textos cargados para la ronda de tipo: ${textType}`);
      }

      const selectedText = texts[Math.floor(Math.random() * texts.length)];
      setActiveText(selectedText);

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

      // Almacenar el ID de la sesión activa para detectar recargas forzadas
      localStorage.setItem('uleam_active_session_id', session.id);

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

    if (currentRound === 'classification_1') {
      setClass1Score(metrics.score);
    }

    const sessionDataToUpdate = {
      wpm: metrics.wpm,
      accuracy: metrics.accuracy,
      score: metrics.score,
      keystroke_log: metrics.keystrokeLog,
      flags: metrics.flags,
      completed: true,
      validated: metrics.flags.length === 0, // Auto-validado si no hay advertencias
    };

    try {
      const { data: updated, error: updateError } = await supabase
        .from('test_sessions')
        .update(sessionDataToUpdate)
        .eq('id', activeSession.id)
        .select()
        .single();

      if (updateError) throw updateError;
      
      localStorage.removeItem('uleam_active_session_id');
      setActiveSession(updated);
      setStatus('results');
    } catch (err) {
      console.error('Error al guardar los resultados, usando backup local:', err);
      
      const pendingBackupsStr = localStorage.getItem('uleam_pending_results');
      const pendingBackups = pendingBackupsStr ? JSON.parse(pendingBackupsStr) : [];
      pendingBackups.push({
        sessionId: activeSession.id,
        metrics: sessionDataToUpdate
      });
      localStorage.setItem('uleam_pending_results', JSON.stringify(pendingBackups));

      localStorage.removeItem('uleam_active_session_id');

      const localUpdatedSession = {
        ...activeSession,
        ...sessionDataToUpdate
      };
      setActiveSession(localUpdatedSession);
      setStatus('results');
      setErrorMsg('Tus resultados se guardaron localmente debido a una falla de red. Se subirán automáticamente al recuperar la conexión.');
    } finally {
      setDbLoading(false);
    }
  };

  // Avanzar flujo al validar
  const handleResultsValidated = async () => {
    setErrorMsg('');
    if (currentRound === 'classification_1') {
      updateRound('classification_2');
      setStatus('ready');
    } else if (currentRound === 'classification_2') {
      setStatus('waiting_final');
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
  if (loading || (dbLoading && status === 'ready') || isInitializing) {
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
            <span className="text-cyan-400">⚡</span> Concurso Digitación ULEAM 2026
          </h1>
          <p className="text-xs text-slate-400">Carrera de Ingeniería en Desarrollo de Software</p>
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
            {currentRound === 'classification_2' && class1Score > 0 && (
              <div className="mb-4 bg-cyan-500/10 border border-cyan-500/20 rounded-xl p-3 text-xs font-mono text-cyan-300 max-w-xs mx-auto">
                Puntaje Clasificatoria 1: <span className="font-bold text-white">{class1Score.toFixed(2)}</span>
              </div>
            )}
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
            onDisqualify={handleInstantDisqualification}
          />
        )}

        {/* Estado: Pantalla de resultados bloqueada esperando validación */}
        {status === 'results' && activeSession && (
          <ResultsScreen
            sessionId={activeSession.id}
            wpm={parseFloat(activeSession.wpm)}
            accuracy={parseFloat(activeSession.accuracy)}
            score={parseFloat(activeSession.score)}
            accumulatedScore={currentRound === 'classification_2' ? (class1Score + parseFloat(activeSession.score)) : null}
            flags={activeSession.flags}
            onContinue={handleResultsValidated}
          />
        )}

        {/* Estado: Sala de Espera de la Final (Polling) */}
        {status === 'waiting_final' && (
          <div className="max-w-xl mx-auto w-full text-center bg-white/5 border border-white/10 p-8 rounded-2xl shadow-2xl backdrop-blur-md">
            <div className="relative w-20 h-20 mx-auto mb-6">
              <div className="absolute inset-0 border-4 border-cyan-500/20 rounded-full"></div>
              <div className="absolute inset-0 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin"></div>
              <div className="absolute inset-0 flex items-center justify-center text-2xl animate-pulse">
                ⏳
              </div>
            </div>
            <h2 className="text-2xl font-extrabold text-white mb-3">Sala de Espera</h2>
            <p className="text-slate-300 text-sm mb-4 leading-relaxed">
              ¡Has completado tus dos intentos!.
            </p>
            <p className="text-slate-400 text-xs leading-relaxed bg-black/20 p-4 rounded-xl border border-white/5 font-mono">
              ¡Por favor, espera a que los demas participantes terminen sus actividades!
            </p>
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
                  Has quedado en el <strong>TOP 4</strong> de los mejores puntajes. Saed te mira orgulloso xd.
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
                <h2 className="text-2xl font-extrabold text-white">(Ranking ULEAM)</h2>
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
        Jornada Académica - ULEAM 2026 | TEAM los hijos de Andres Bone
      </footer>

    </div>
  );
}
