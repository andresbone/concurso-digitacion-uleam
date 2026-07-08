'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import LoginForm from '../components/LoginForm';
import { useCompetition } from '../hooks/useCompetition';

export default function LoginPage() {
  const { participant, login, loading } = useCompetition();
  const router = useRouter();

  // Redirigir al concurso si ya existe una sesión activa
  useEffect(() => {
    if (!loading && participant) {
      router.push('/concurso');
    }
  }, [participant, loading, router]);

  const handleLogin = async (nickname) => {
    await login(nickname);
    router.push('/concurso');
  };

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[80vh] text-white">
        <div className="w-12 h-12 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-sm text-slate-400 font-mono tracking-wider">Cargando aplicación...</p>
      </div>
    );
  }

  return (
    <main className="flex-1 flex flex-col items-center justify-center p-6 min-h-[85vh]">
      <LoginForm onLogin={handleLogin} isLoading={loading} />
    </main>
  );
}
