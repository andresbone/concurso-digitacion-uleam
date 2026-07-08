import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * Hook personalizado para controlar el estado del test de digitación,
 * el temporizador, el registro de pulsaciones y las medidas anti-trampas.
 * 
 * @param {string} text - El texto del concurso a escribir.
 * @param {number} durationSeconds - Duración de la prueba en segundos.
 * @param {function} onComplete - Callback que se ejecuta cuando finaliza el test.
 */
export function useTypingTest(text, durationSeconds, onComplete) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [typedText, setTypedText] = useState('');
  const [isStarted, setIsStarted] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [keystrokeLog, setKeystrokeLog] = useState([]);
  const [flags, setFlags] = useState([]);
  const [timeLeft, setTimeLeft] = useState(durationSeconds);
  
  const startTimeRef = useRef(null);
  const timerRef = useRef(null);

  // Reiniciar el test si el texto o la duración cambia
  useEffect(() => {
    setCurrentIndex(0);
    setTypedText('');
    setIsStarted(false);
    setIsCompleted(false);
    setKeystrokeLog([]);
    setFlags([]);
    setTimeLeft(durationSeconds);
    startTimeRef.current = null;
    
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }
  }, [text, durationSeconds]);

  // Completar el test de forma limpia
  const completeTest = useCallback(() => {
    setIsCompleted(true);
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    if (onComplete) {
      onComplete();
    }
  }, [onComplete]);

  // Efecto del Temporizador
  useEffect(() => {
    if (isStarted && !isCompleted) {
      timerRef.current = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(timerRef.current);
            completeTest();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [isStarted, isCompleted, completeTest]);

  // Medida Anti-Trampa: Detectar pérdida de foco de la ventana (Blur)
  useEffect(() => {
    const handleBlur = () => {
      if (isStarted && !isCompleted) {
        setFlags((prev) => {
          if (!prev.includes('window_unfocused')) {
            console.log('Alerta: Ventana desenfocada detectada.');
            return [...prev, 'window_unfocused'];
          }
          return prev;
        });
      }
    };

    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('blur', handleBlur);
    };
  }, [isStarted, isCompleted]);

  // Manejar el cambio en el input de texto
  const handleInput = useCallback((value) => {
    if (isCompleted || !text) return;

    // Iniciar el temporizador en la primera pulsación de tecla
    if (!isStarted) {
      setIsStarted(true);
      startTimeRef.current = Date.now();
    }

    const prevLength = typedText.length;
    const currentLength = value.length;
    const diff = currentLength - prevLength;

    // Medida Anti-Trampa: Detección de inserción masiva de texto (ej. copiar/pegar evadiendo el paste event)
    if (diff > 1) {
      setFlags((prev) => {
        if (!prev.includes('mass_insertion')) {
          console.log('Alerta: Inserción masiva de texto detectada.');
          return [...prev, 'mass_insertion'];
        }
        return prev;
      });
      // Bloquear la entrada descartando la inserción masiva
      return;
    }

    const now = Date.now();
    const timeDelta = startTimeRef.current ? now - startTimeRef.current : 0;

    if (currentLength > prevLength) {
      // Caracter añadido
      const charTyped = value[value.length - 1];
      const expectedChar = text[prevLength];
      const isCorrect = charTyped === expectedChar;

      // Registrar pulsación en el log
      setKeystrokeLog((prev) => [
        ...prev,
        {
          key: charTyped,
          time: timeDelta,
          correct: isCorrect,
          index: prevLength
        }
      ]);

      setCurrentIndex(currentLength);
      setTypedText(value);

      // Si se completa todo el texto, terminar
      if (currentLength === text.length) {
        completeTest();
      }
    } else if (currentLength < prevLength) {
      // Retroceso / Borrado (Backspace)
      setKeystrokeLog((prev) => [
        ...prev,
        {
          key: 'Backspace',
          time: timeDelta,
          correct: true,
          index: currentLength
        }
      ]);

      setCurrentIndex(currentLength);
      setTypedText(value);
    }
  }, [typedText, text, isStarted, isCompleted, completeTest]);

  // Registrar banderas desde el exterior (ej. bloqueos de pegado detectados por el componente UI)
  const addFlag = useCallback((flagName) => {
    setFlags((prev) => {
      if (!prev.includes(flagName)) {
        console.log(`Alerta Anti-trampa registrada: ${flagName}`);
        return [...prev, flagName];
      }
      return prev;
    });
  }, []);

  return {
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
  };
}
