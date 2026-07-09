'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../lib/supabase';

export default function AdminPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [password, setPassword] = useState('');
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  
  // Gestión de Textos en el Admin
  const [texts, setTexts] = useState([]);
  const [newTextContent, setNewTextContent] = useState('');
  const [newTextType, setNewTextType] = useState('classification');
  const [newTextTitle, setNewTextTitle] = useState('');
  const [activeTab, setActiveTab] = useState('sessions'); // sessions -> texts
  const [isClosingClassifications, setIsClosingClassifications] = useState(false);

  const judgePassword = process.env.NEXT_PUBLIC_JUDGE_PASSWORD || 'ULEAM2025';

  // Verificar si ya está autenticado en sessionStorage
  useEffect(() => {
    const authStatus = sessionStorage.getItem('uleam_judge_auth');
    if (authStatus === 'true') {
      setIsAuthenticated(true);
    }
  }, []);

  // Cargar todas las sesiones y textos desde Supabase
  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      // Cargar sesiones de prueba con información de los participantes
      const { data: sessionData, error: sessionError } = await supabase
        .from('test_sessions')
        .select(`
          id,
          round,
          wpm,
          accuracy,
          score,
          completed,
          validated,
          flags,
          created_at,
          participants (
            id,
            nickname,
            banned
          ),
          texts (
            title
          )
        `)
        .order('created_at', { ascending: false });

      if (sessionError) throw sessionError;
      setSessions(sessionData || []);

      // Cargar textos de la base de datos
      const { data: textData, error: textError } = await supabase
        .from('texts')
        .select('*')
        .order('created_at', { ascending: false });

      if (textError) throw textError;
      setTexts(textData || []);
    } catch (err) {
      console.error('Error al cargar datos en panel de administración:', err);
      setErrorMsg('Error de conexión al cargar datos.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Cargar datos cuando el juez se autentique
  useEffect(() => {
    if (isAuthenticated) {
      loadAdminData();
    }
  }, [isAuthenticated, loadAdminData]);

  // Manejar Login del Juez
  const handleLogin = (e) => {
    e.preventDefault();
    if (password === judgePassword) {
      setIsAuthenticated(true);
      sessionStorage.setItem('uleam_judge_auth', 'true');
      setErrorMsg('');
    } else {
      setErrorMsg('Contraseña de Juez incorrecta.');
      setPassword('');
    }
  };

  // Desloguearse
  const handleLogout = () => {
    setIsAuthenticated(false);
    sessionStorage.removeItem('uleam_judge_auth');
    setPassword('');
  };

  // Validar una prueba manualmente
  const validateSession = async (sessionId) => {
    try {
      const { error } = await supabase
        .from('test_sessions')
        .update({ validated: true })
        .eq('id', sessionId);

      if (error) throw error;
      
      // Actualizar estado local de forma reactiva
      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, validated: true } : s))
      );
    } catch (err) {
      console.error('Error al validar sesión:', err);
      alert('Error al validar la sesión.');
    }
  };

  // Registrar un nuevo texto para el concurso
  const handleAddText = async (e) => {
    e.preventDefault();
    if (!newTextContent.trim()) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('texts')
        .insert([
          {
            content: newTextContent.trim(),
            type: newTextType,
            title: newTextTitle.trim() || `Texto ${newTextType === 'final' ? 'Final' : 'Clasificatoria'}`,
          },
        ])
        .select();

      if (error) throw error;

      setTexts((prev) => [data[0], ...prev]);
      setNewTextContent('');
      setNewTextTitle('');
      alert('Texto agregado con éxito.');
    } catch (err) {
      console.error('Error al añadir texto:', err);
      alert('Error al agregar el texto.');
    } finally {
      setLoading(false);
    }
  };

  // Eliminar un texto del concurso
  const handleDeleteText = async (textId) => {
    if (!confirm('¿Estás seguro de que deseas eliminar este texto? Las sesiones que hagan referencia a él podrían verse afectadas.')) return;
    try {
      const { error } = await supabase.from('texts').delete().eq('id', textId);
      if (error) throw error;
      setTexts((prev) => prev.filter((t) => t.id !== textId));
    } catch (err) {
      console.error('Error al eliminar texto:', err);
      alert('Error al eliminar el texto.');
    }
  };

  // Exportar resultados generales en formato CSV
  const exportToCSV = () => {
    if (sessions.length === 0) return;

    const headers = [
      'ID Participante',
      'Participante',
      'Ronda',
      'Texto Asignado',
      'PPM (WPM)',
      'Precision (%)',
      'Puntaje Final',
      'Completado',
      'Validado',
      'Alertas de Trampa',
      'Fecha y Hora'
    ];

    const rows = sessions.map((s) => [
      s.participants?.id || '—',
      s.participants?.nickname || 'Anónimo',
      s.round,
      s.texts?.title || '—',
      s.wpm,
      s.accuracy,
      s.score,
      s.completed ? 'SI' : 'NO',
      s.validated ? 'SI' : 'NO',
      (s.flags || []).join('; ') || 'Ninguna',
      new Date(s.created_at).toLocaleString()
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map((row) => row.map((val) => `"${val}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `resultados_digitacion_uleam_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Publicar finalistas calculando el TOP 4 y empates
  const handlePublishFinalists = async () => {
    if (sessions.length === 0) return;
    if (!confirm('¿Estás seguro de que deseas cerrar las clasificatorias y habilitar la final para el TOP 4 (y sus empates)?')) return;
    setIsClosingClassifications(true);
    try {
      // 1. Obtener todas las sesiones de clasificación completadas y validadas
      const { data: classSessions, error } = await supabase
        .from('test_sessions')
        .select('participant_id, score, round, validated, completed')
        .in('round', ['classification_1', 'classification_2'])
        .eq('completed', true)
        .eq('validated', true);
        
      if (error) throw error;

      // 2. Agrupar por participante y obtener su mejor intento por ronda
      const bestScoresMap = {};
      classSessions.forEach((s) => {
        const scoreVal = parseFloat(s.score) || 0;
        const pid = s.participant_id;
        if (!bestScoresMap[pid]) {
          bestScoresMap[pid] = { classification_1: 0, classification_2: 0 };
        }
        if (s.round === 'classification_1') {
          bestScoresMap[pid].classification_1 = Math.max(bestScoresMap[pid].classification_1, scoreVal);
        } else if (s.round === 'classification_2') {
          bestScoresMap[pid].classification_2 = Math.max(bestScoresMap[pid].classification_2, scoreVal);
        }
      });

      // 3. Calcular la sumatoria de clasificatorias 1 y 2
      const sortedBestScores = Object.keys(bestScoresMap).map((id) => ({
        participant_id: id,
        score: bestScoresMap[id].classification_1 + bestScoresMap[id].classification_2
      })).sort((a, b) => b.score - a.score);

      if (sortedBestScores.length === 0) {
        alert('No hay puntuaciones de clasificación validadas por los jueces para procesar.');
        return;
      }

      // 4. Seleccionar TOP 4 considerando empates
      let finalistsLimit = 4;
      if (sortedBestScores.length > 4) {
        const thresholdScore = sortedBestScores[3].score;
        finalistsLimit = sortedBestScores.filter(item => item.score >= thresholdScore).length;
      }
      const finalists = sortedBestScores.slice(0, Math.max(4, finalistsLimit));

      // 5. Pre-autorizar las sesiones de ronda final
      const inserts = [];
      for (const f of finalists) {
        const { data: exists, error: checkError } = await supabase
          .from('test_sessions')
          .select('id')
          .eq('participant_id', f.participant_id)
          .eq('round', 'final')
          .maybeSingle();

        if (checkError) throw checkError;

        if (!exists) {
          inserts.push({
            participant_id: f.participant_id,
            round: 'final',
            completed: false,
            validated: false,
            wpm: 0,
            accuracy: 0,
            score: 0
          });
        }
      }

      if (inserts.length > 0) {
        const { error: insertError } = await supabase.from('test_sessions').insert(inserts);
        if (insertError) throw insertError;
        alert(`¡Finalistas publicados con éxito! Se habilitó la final para ${inserts.length} participantes.`);
      } else {
        alert('Los finalistas ya habían sido publicados anteriormente.');
      }
      await loadAdminData();
    } catch (err) {
      console.error('Error al publicar finalistas:', err);
      alert('Error al publicar finalistas.');
    } finally {
      setIsClosingClassifications(false);
    }
  };

  // Pantalla de Login de Juez
  if (!isAuthenticated) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center p-6 text-white select-none">
        <div className="w-full max-w-md bg-white/5 backdrop-blur-lg border border-white/10 rounded-2xl p-8 shadow-2xl">
          <div className="text-center mb-6">
            <span className="text-3xl">🔑</span>
            <h2 className="text-2xl font-extrabold text-white mt-2">Panel del Juez</h2>
            <p className="text-slate-400 text-xs mt-1">Requiere contraseña de administrador</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Contraseña de Seguridad
              </label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 text-sm"
              />
            </div>
            {errorMsg && <p className="text-red-400 text-xs text-center font-medium animate-pulse">{errorMsg}</p>}
            <button
              type="submit"
              className="w-full py-2.5 bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-600 hover:to-cyan-600 text-white font-bold rounded-xl shadow-lg transition-colors cursor-pointer"
            >
              Ingresar al Panel
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <div className="flex-1 w-full max-w-6xl mx-auto px-4 py-8 flex flex-col min-h-screen justify-between text-white">
      
      {/* Header */}
      <header className="flex justify-between items-center mb-8 border-b border-white/10 pb-4 select-none">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <span className="text-cyan-400">⚙️</span> ULEAM Panel del Juez
          </h1>
          <p className="text-xs text-slate-400">Consola de control, auditoría y textos</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={loadAdminData}
            disabled={loading}
            className="px-3.5 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold rounded-lg flex items-center gap-1 transition-all cursor-pointer text-slate-300 hover:text-white"
          >
            🔄 Recargar
          </button>
          <button
            onClick={handleLogout}
            className="px-3.5 py-1.5 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-xs font-semibold rounded-lg text-red-400 transition-all cursor-pointer"
          >
            Cerrar Sesión
          </button>
        </div>
      </header>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-white/5 pb-3">
        <button
          onClick={() => setActiveTab('sessions')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
            activeTab === 'sessions' ? 'bg-cyan-500 text-white' : 'bg-white/5 text-slate-400 hover:text-white'
          }`}
        >
          Resultados de Participantes ({sessions.length})
        </button>
        <button
          onClick={() => setActiveTab('texts')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
            activeTab === 'texts' ? 'bg-cyan-500 text-white' : 'bg-white/5 text-slate-400 hover:text-white'
          }`}
        >
          Banco de Textos ({texts.length})
        </button>
      </div>

      {/* Cuerpo Principal */}
      <div className="flex-1">
        {errorMsg && (
          <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-4 rounded-xl text-center text-sm mb-6">
            ⚠️ {errorMsg}
          </div>
        )}

        {/* Tab 1: Sesiones de Prueba */}
        {activeTab === 'sessions' && (
          <div className="bg-white/5 border border-white/10 p-6 rounded-2xl shadow-xl backdrop-blur-md">
            <div className="flex justify-between items-center mb-6 flex-wrap gap-4">
              <div>
                <h3 className="text-lg font-bold">Listado de Pruebas Realizadas</h3>
                <p className="text-xs text-slate-400 mt-0.5">Audite las alertas anti-trampa y valide los resultados del concurso.</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handlePublishFinalists}
                  disabled={sessions.length === 0 || isClosingClassifications}
                  className="px-4 py-2 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white font-bold rounded-lg text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {isClosingClassifications ? 'Publicando...' : '🏆 Publicar Finalistas (TOP 4)'}
                </button>
                <button
                  onClick={exportToCSV}
                  disabled={sessions.length === 0}
                  className="px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-bold rounded-lg text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  📥 Exportar CSV
                </button>
              </div>
            </div>

            {loading && sessions.length === 0 ? (
              <div className="text-center py-12">
                <div className="w-8 h-8 border-3 border-cyan-400 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
                <p className="text-xs text-slate-400 font-mono">Cargando sesiones...</p>
              </div>
            ) : sessions.length === 0 ? (
              <div className="text-center py-12 text-slate-500 text-sm font-mono">
                Ninguna prueba registrada en el concurso por ahora.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-mono">
                  <thead>
                    <tr className="border-b border-white/15 text-[10px] uppercase font-bold tracking-wider text-slate-400">
                      <th className="py-3 px-3">Participante</th>
                      <th className="py-3 px-3">Ronda</th>
                      <th className="py-3 px-3 text-center">PPM (WPM)</th>
                      <th className="py-3 px-3 text-center">Precisión</th>
                      <th className="py-3 px-3 text-center">Puntaje</th>
                      <th className="py-3 px-3">Alertas Trampa</th>
                      <th className="py-3 px-3">Estado</th>
                      <th className="py-3 px-3 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {sessions.map((s, idx) => {
                      const hasFlags = s.flags && s.flags.length > 0;
                      
                      return (
                        <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                          <td className="py-3.5 px-3 font-sans font-bold text-white flex items-center gap-2">
                             {s.participants?.nickname || 'Anónimo'}
                             {s.participants?.banned && (
                               <span className="px-1.5 py-0.5 bg-red-500/20 border border-red-500/35 text-red-400 rounded text-[9px] font-extrabold uppercase tracking-wide">
                                 Baneado
                                </span>
                             )}
                           </td>
                          <td className="py-3.5 px-3 text-slate-300">
                            {s.round === 'classification_1' && 'Clasificatoria 1'}
                            {s.round === 'classification_2' && 'Clasificatoria 2'}
                            {s.round === 'final' && 'Final'}
                          </td>
                          <td className="py-3.5 px-3 text-center text-cyan-400 font-bold">{s.wpm}</td>
                          <td className="py-3.5 px-3 text-center text-teal-400 font-bold">{s.accuracy}%</td>
                          <td className="py-3.5 px-3 text-center font-bold text-white bg-white/[0.02]">{s.score}</td>
                          <td className="py-3.5 px-3">
                            {hasFlags ? (
                              <div className="flex flex-wrap gap-1 max-w-[200px]">
                                {s.flags.map((f, i) => (
                                  <span key={i} className="px-1.5 py-0.5 bg-red-500/20 border border-red-500/30 text-red-400 rounded text-[9px] font-bold">
                                    {f === 'window_unfocused' ? 'Foco perdido' : f === 'mass_insertion' ? 'Inyección masiva' : f === 'paste_attempt' ? 'Pegado' : f}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-emerald-500 text-[10px] font-bold">Limpio ✓</span>
                            )}
                          </td>
                          <td className="py-3.5 px-3">
                            {s.validated ? (
                              <span className="px-2 py-0.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-[4px] font-bold">
                                Validado
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-amber-500/10 border border-amber-500/20 text-amber-400 rounded-[4px] font-bold">
                                Pendiente
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-3 text-right">
                            {!s.validated && s.completed ? (
                              <button
                                onClick={() => validateSession(s.id)}
                                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded text-[10px] cursor-pointer transition-colors"
                              >
                                Validar
                              </button>
                            ) : (
                              <span className="text-slate-500">—</span>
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

        {/* Tab 2: Banco de Textos */}
        {activeTab === 'texts' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Formulario para agregar texto */}
            <div className="bg-white/5 border border-white/10 p-6 rounded-2xl shadow-xl h-fit">
              <h3 className="text-base font-bold mb-4">Agregar Nuevo Texto</h3>
              <form onSubmit={handleAddText} className="space-y-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Título / Identificador</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Algoritmo MergeSort"
                    value={newTextTitle}
                    onChange={(e) => setNewTextTitle(e.target.value)}
                    className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Ronda Asignada</label>
                  <select
                    value={newTextType}
                    onChange={(e) => setNewTextType(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-900 border border-white/10 rounded-lg text-white focus:outline-none focus:ring-1 focus:ring-cyan-500 text-xs"
                  >
                    <option value="classification">Clasificatoria</option>
                    <option value="final">Final</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Contenido del Texto</label>
                  <textarea
                    required
                    rows={6}
                    placeholder="Escriba aquí el párrafo completo..."
                    value={newTextContent}
                    onChange={(e) => setNewTextContent(e.target.value)}
                    className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 text-xs font-mono resize-y"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2 bg-cyan-600 hover:bg-cyan-700 text-white font-bold rounded-lg text-xs transition-colors cursor-pointer"
                >
                  {loading ? 'Guardando...' : 'Guardar en Base de Datos'}
                </button>
              </form>
            </div>

            {/* Listado de textos */}
            <div className="bg-white/5 border border-white/10 p-6 rounded-2xl shadow-xl lg:col-span-2">
              <h3 className="text-base font-bold mb-4">Textos Registrados en la Base de Datos</h3>
              
              {loading && texts.length === 0 ? (
                <div className="text-center py-12">
                  <div className="w-8 h-8 border-3 border-cyan-400 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
                  <p className="text-xs text-slate-400 font-mono">Cargando textos...</p>
                </div>
              ) : texts.length === 0 ? (
                <div className="text-center py-12 text-slate-500 text-sm font-mono">
                  Aún no hay textos creados. Agregue uno a la izquierda.
                </div>
              ) : (
                <div className="space-y-4 max-h-[500px] overflow-y-auto pr-2">
                  {texts.map((t) => (
                    <div key={t.id} className="bg-white/[0.02] border border-white/5 rounded-xl p-4 flex flex-col justify-between hover:border-white/10 transition-all">
                      <div className="flex justify-between items-start mb-2">
                        <div>
                          <h4 className="text-sm font-bold text-white font-sans">{t.title}</h4>
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold uppercase mt-1 ${
                            t.type === 'final' 
                              ? 'bg-purple-500/20 text-purple-400 border border-purple-500/20' 
                              : 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/20'
                          }`}>
                            {t.type === 'final' ? 'Ronda Final' : 'Clasificatoria'}
                          </span>
                        </div>
                        <button
                          onClick={() => handleDeleteText(t.id)}
                          className="text-[10px] bg-red-500/10 hover:bg-red-500/20 text-red-400 px-2 py-1 rounded border border-red-500/15 cursor-pointer transition-colors"
                        >
                          Eliminar
                        </button>
                      </div>
                      <p className="text-xs font-mono text-slate-400 bg-black/20 p-3 rounded leading-relaxed break-words whitespace-pre-wrap">
                        {t.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="text-center text-[10px] text-slate-500 mt-8 border-t border-white/5 pt-4 select-none">
        FACCI - ULEAM Juez Dashboard 2026.
      </footer>

    </div>
  );
}
