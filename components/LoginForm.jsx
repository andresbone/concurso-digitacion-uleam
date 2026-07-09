'use client';

import { useState, useEffect } from 'react';

/**
 * Formulario de Login con diseño Glassmorphism y validaciones de ULEAM.
 * Solo requiere un apodo/nombre para identificarse.
 * 
 * @param {object} props
 * @param {function} props.onLogin - Función que maneja la autenticación/registro.
 * @param {boolean} props.isLoading - Estado de carga de la llamada a la base de datos.
 */
export default function LoginForm({ onLogin, isLoading }) {
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const banMsg = sessionStorage.getItem('uleam_ban_message');
      if (banMsg) {
        setError(banMsg);
        sessionStorage.removeItem('uleam_ban_message');
      }
    }
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedNickname = nickname.trim();

    // Validaciones
    if (trimmedNickname.length < 3) {
      setError('El apodo debe tener al menos 3 caracteres.');
      return;
    }

    if (trimmedNickname.length > 30) {
      setError('El apodo no puede exceder los 30 caracteres.');
      return;
    }

    // Regla de caracteres permitidos (letras, números, espacios y guiones)
    const regex = /^[a-zA-Z0-9áéíóúÁÉÍÓÚñÑ\s\-_]+$/;
    if (!regex.test(trimmedNickname)) {
      setError('El apodo solo puede contener letras, números, espacios, guiones y guiones bajos.');
      return;
    }

    try {
      await onLogin(trimmedNickname);
    } catch (err) {
      if (err.message === 'NICKNAME_TAKEN') {
        setError('Este apodo ya está registrado en otro dispositivo. Elige uno diferente.');
      } else if (err.message === 'BANNED_PARTICIPANT') {
        setError('Este participante ha sido descalificado y suspendido permanentemente del concurso por cometer una infracción.');
      } else {
        setError('Error al registrar el participante. Intente con otro nombre.');
      }
      console.error(err);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto">
      <div className="bg-white/5 backdrop-blur-lg border border-white/10 rounded-2xl p-8 shadow-2xl transition-all duration-300 hover:shadow-cyan-500/10 hover:border-white/20">
        <div className="text-center mb-8">
          <div className="inline-block px-3 py-1 text-xs font-semibold text-cyan-400 bg-cyan-400/10 border border-cyan-400/20 rounded-full mb-3 uppercase tracking-wider">
            ULEAM - Jornada Académica 2026
          </div>
          <h2 className="text-3xl font-extrabold text-white tracking-tight">
            Concurso de Digitación
          </h2>
          <p className="text-slate-400 text-sm mt-2">
            Registra tu usuario para comenzar la prueba
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label htmlFor="nickname" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
              Usuario
            </label>
            <input
              id="nickname"
              type="text"
              required
              disabled={isLoading}
              maxLength={35}
              placeholder="Ej. JuanPerez_2025"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="w-full px-4 py-3 bg-white/5 border border-white/15 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent transition-all duration-200 disabled:opacity-50"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck="false"
            />
            {error && (
              <p className="text-red-400 text-xs mt-2 flex items-center gap-1 font-medium animate-pulse">
                <span>⚠</span> {error}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoading || !nickname.trim()}
            className="w-full py-3.5 px-4 bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-600 hover:to-cyan-600 text-white font-bold rounded-xl shadow-lg shadow-teal-500/20 transition-all duration-200 transform hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none disabled:shadow-none"
          >
            {isLoading ? (
              <div className="flex items-center justify-center gap-2">
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                <span>Registrando...</span>
              </div>
            ) : (
              'Ingresar'
            )}
          </button>
        </form>

        <div className="mt-6 pt-6 border-t border-white/10 text-[11px] text-slate-400 space-y-2.5">
          <h3 className="font-bold text-slate-300 uppercase tracking-wider text-[10px]">⚠️ Normas y Prohibiciones</h3>
          <p className="leading-relaxed">Durante el concurso está estrictamente prohibido:</p>
          <ul className="list-disc pl-4 space-y-1 font-sans">
            <li>Utilizar software de autocorrección o predicción de texto.</li>
            <li>Emplear macros, automatizaciones, copiar o pegar texto.</li>
            <li>Cambiar de pestaña/ventana.</li>
            <li>Recibir ayuda de terceros o consultar otros sitios web.</li>
            <li>Intercambiar dispositivos durante la competencia.</li>
          </ul>
          <p className="text-red-400 font-medium">El incumplimiento de estas normas resultará en la descalificación inmediata del participante.</p>
        </div>
      </div>

      <div className="text-center mt-6 text-xs text-slate-500">
        Software 6to Semestre - ULEAM 2026
      </div>
    </div>
  );
}
