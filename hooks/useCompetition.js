import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';

const PARTICIPANT_KEY = 'uleam_typing_participant';
const ROUND_KEY = 'uleam_typing_round';

export function useCompetition() {
  const [participant, setParticipant] = useState(null);
  const [currentRound, setCurrentRound] = useState('login'); // login -> classification_1 -> classification_2 -> final -> ranking
  const [loading, setLoading] = useState(true);

  // Cargar estado inicial desde localStorage al iniciar
  useEffect(() => {
    try {
      const storedParticipant = localStorage.getItem(PARTICIPANT_KEY);
      const storedRound = localStorage.getItem(ROUND_KEY);

      if (storedParticipant) {
        setParticipant(JSON.parse(storedParticipant));
        if (storedRound) {
          setCurrentRound(storedRound);
        } else {
          setCurrentRound('classification_1');
        }
      }
    } catch (error) {
      console.error('Error al cargar datos de localStorage:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  // Registrar / Login del participante
  const login = useCallback(async (nickname) => {
    setLoading(true);
    try {
      const REGISTERED_DICT_KEY = 'uleam_registered_participants';
      // Intentar buscar participante existente por nickname
      const { data: existing, error: fetchError } = await supabase
        .from('participants')
        .select('*')
        .eq('nickname', nickname)
        .maybeSingle();

      if (fetchError) throw fetchError;

      let activeParticipant = existing;

      if (existing) {
        // Verificar si está baneado en la base de datos
        if (existing.banned) {
          throw new Error('BANNED_PARTICIPANT');
        }

        // Verificar si la sesión pertenece a este mismo navegador usando el diccionario permanente
        const dictStr = typeof window !== 'undefined' ? localStorage.getItem(REGISTERED_DICT_KEY) : null;
        const dict = dictStr ? JSON.parse(dictStr) : {};
        const registeredId = dict[nickname];

        if (!registeredId || registeredId !== existing.id) {
          throw new Error('NICKNAME_TAKEN');
        }
      } else {
        // Crear uno nuevo si no existe y registrarlo localmente
        const { data: created, error: createError } = await supabase
          .from('participants')
          .insert([{ nickname }])
          .select()
          .single();

        if (createError) throw createError;
        activeParticipant = created;

        const dictStr = typeof window !== 'undefined' ? localStorage.getItem(REGISTERED_DICT_KEY) : null;
        const dict = dictStr ? JSON.parse(dictStr) : {};
        dict[nickname] = created.id;
        localStorage.setItem(REGISTERED_DICT_KEY, JSON.stringify(dict));
      }

      // Guardar en state y localStorage
      setParticipant(activeParticipant);
      localStorage.setItem(PARTICIPANT_KEY, JSON.stringify(activeParticipant));
      
      // Inicializar en ronda 1
      setCurrentRound('classification_1');
      localStorage.setItem(ROUND_KEY, 'classification_1');
      return activeParticipant;
    } catch (error) {
      console.error('Error durante el login:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  // Cambiar de ronda
  const updateRound = useCallback((round) => {
    setCurrentRound(round);
    localStorage.setItem(ROUND_KEY, round);
  }, []);

  // Cerrar sesión / Reiniciar
  const logout = useCallback(() => {
    setParticipant(null);
    setCurrentRound('login');
    localStorage.removeItem(PARTICIPANT_KEY);
    localStorage.removeItem(ROUND_KEY);
  }, []);

  /**
   * Verifica si el participante actual clasifica para la ronda final.
   * Reglas:
   * - 4 mejores puntuaciones avanzan a la final
   * - En caso de empate en el 4to puesto, todos los empatados clasifican
   * 
   * @returns {Promise<boolean>} True si califica para la final, False de lo contrario.
   */
  const checkQualification = useCallback(async (pId) => {
    const targetId = pId || participant?.id;
    if (!targetId) return false;

    try {
      // 1. Obtener todas las sesiones de clasificación completadas y validadas
      const { data: sessions, error } = await supabase
        .from('test_sessions')
        .select('participant_id, score, validated')
        .in('round', ['classification_1', 'classification_2'])
        .eq('completed', true)
        .eq('validated', true); // Solo consideramos puntuaciones validadas por el juez

      if (error) throw error;

      if (!sessions || sessions.length === 0) return false;

      // 2. Agrupar por participante y obtener su mejor puntuación
      const bestScoresMap = {};
      sessions.forEach((s) => {
        const scoreVal = parseFloat(s.score);
        if (!bestScoresMap[s.participant_id] || scoreVal > bestScoresMap[s.participant_id]) {
          bestScoresMap[s.participant_id] = scoreVal;
        }
      });

      // Convertir a un arreglo de objetos [{ participant_id, score }]
      const sortedBestScores = Object.keys(bestScoresMap).map((id) => ({
        participant_id: id,
        score: bestScoresMap[id]
      })).sort((a, b) => b.score - a.score); // Ordenar descendente por puntuación

      console.log('Tabla de mejores clasificados:', sortedBestScores);

      // 3. Determinar si el participante está en el Top 4 (considerando empates)
      if (sortedBestScores.length <= 4) {
        // Si hay 4 o menos participantes con registros validados, todos los válidos clasifican
        return sortedBestScores.some((item) => item.participant_id === targetId);
      }

      // Obtener la puntuación del 4to puesto (índice 3)
      const thresholdScore = sortedBestScores[3].score;

      // Buscar la puntuación del participante actual
      const participantBestScore = bestScoresMap[targetId];

      if (participantBestScore === undefined) return false;

      // Clasifica si su mejor puntuación es mayor o igual a la del 4to puesto
      return participantBestScore >= thresholdScore;
    } catch (err) {
      console.error('Error al verificar calificación para la final:', err);
      return false;
    }
  }, [participant]);

  return {
    participant,
    currentRound,
    loading,
    login,
    updateRound,
    logout,
    checkQualification
  };
}
