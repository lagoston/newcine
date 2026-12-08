import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Session, User, AuthError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { getPendingInvite, getPendingOrigin, redeemPendingInvite } from './invite';
import i18n from '../i18n';
// 19/11/2026 (Reborn, onda 2b): a casca numa ida só. Importa dos arquivos, não
// de './data' (o index passa por use.ts, que importa este arquivo: círculo).
import { startOpeningBoot } from './appBoot';
import { takeBootPart } from './data/boot';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  loading: boolean;
  isPremium: boolean;
  isLifetimePremium: boolean;
  signIn: (email: string, password: string, options?: { storeSession: 'localStorage' | 'sessionStorage' }) => Promise<any>;
  signUp: (email: string, password: string, username: string) => Promise<any>;
  signOut: () => Promise<void>;
  resendVerificationEmail: (email: string) => Promise<void>;
  refreshSession: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  checkPremiumStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPremium, setIsPremium] = useState(false);
  const [isLifetimePremium, setIsLifetimePremium] = useState(false);
  // 18/11/2026 (otimização): a sessão em uso, para reconhecer a "mesma sessão".
  // O supabase-js emite SIGNED_IN a cada volta do app ao primeiro plano
  // (visibilitychange → _recoverAndRefresh), com um objeto novo lido do
  // armazenamento e o MESMO token. Gravar esse objeto re-renderizava todos os
  // consumidores de useAuth (115 componentes na Biblioteca, ~260 ms com CPU 4×)
  // e refazia as 2 RPCs de premium a cada volta. Mesmo token + mesmo usuário =
  // nada mudou: fica a sessão que já estava.
  const sessionRef = useRef<Session | null>(null);

  // Adota a sessão nova só se ela for outra (token ou usuário diferente).
  // Devolve true quando adotou.
  const adoptSession = (next: Session) => {
    const prev = sessionRef.current;
    if (prev && prev.access_token === next.access_token && prev.user.id === next.user.id) return false;
    sessionRef.current = next;
    setSession(next);
    setUser(next.user);
    return true;
  };

  useEffect(() => {
    console.log("🔄 Auth: Initializing...");
    let mounted = true;
    
    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      
      if (error) {
        console.error("❌ Auth: Error getting session", error);
        handleSessionError(error);
        return;
      }
      
      if (data.session) {
        console.log("✅ Auth: Session restored");
        adoptSession(data.session);
        // 19/11/2026 (Reborn, onda 2b): o login foi reconhecido — sai a ida
        // única da casca (e, se a tela é a Home, a das pesadas dela), antes de
        // qualquer componente pedir a sua parte.
        startOpeningBoot(data.session.user.id);
        checkPremiumStatus(data.session.user.id);
      } else {
        console.log("ℹ️ Auth: No session found");
        setSession(null);
        setUser(null);
        setIsPremium(false);
      }
      
      setLoading(false);
    });
    
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, currentSession) => {
        console.log(`🔔 Auth: Event "${event}" occurred`, { currentSession });
        
        if (event === 'PASSWORD_RECOVERY') {
          console.log('🔑 Auth: Password recovery flow detected');
          return;
        }
        
        if (event === 'TOKEN_REFRESHED') {
          console.log('✅ Auth: Token successfully refreshed');
        }

        if (event === 'TOKEN_REFRESH_FAILED') {
          console.log('❌ Auth: Token refresh failed');
          clearAuthState();
          window.location.href = '/auth?error=session_expired';
          return;
        }
        
        if (event === 'SIGNED_OUT') {
          console.log('ℹ️ Auth: User signed out');
          clearAuthState();
        } else if (currentSession) {
          if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
            // 18/11/2026 (otimização): a volta do app repete SIGNED_IN com a
            // mesma sessão; só um login de verdade (outro token) segue adiante.
            const changed = adoptSession(currentSession);
            // (onda 2b) sessão nova, venha por onde vier: a ida da casca sai aqui
            if (changed) startOpeningBoot(currentSession.user.id);
            if (event === 'SIGNED_IN' && changed) {
              checkPremiumStatus(currentSession.user.id);
              void redeemPendingInvite();
            }
          } else {
            // TOKEN_REFRESHED, USER_UPDATED, MFA…: o token ou o usuário mudou
            sessionRef.current = currentSession;
            setSession(currentSession);
            setUser(currentSession.user);
          }
        }
        
        setLoading(false);
      }
    );

    return () => {
      console.log("🧹 Auth: Cleaning up subscription");
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const clearAuthState = () => {
    sessionRef.current = null;
    setSession(null);
    setUser(null);
    setIsPremium(false);
    setIsLifetimePremium(false);

    try {
      localStorage.removeItem('supabase.auth.token');
      localStorage.removeItem('supabase.auth.refreshToken');
    } catch (error) {
      console.error('Error clearing localStorage:', error);
    }
  };

  const handleSessionError = (error: any) => {
    console.error("❌ Auth: Session error", error);
    clearAuthState();
    setLoading(false);
  };

  const checkPremiumStatus = async (userId?: string) => {
    const id = userId ?? user?.id;
    if (!id) return;

    try {
      console.log("🔍 Checking premium status...");

      // 19/11/2026 (Reborn, onda 2b): ao abrir o app, premium e vitalício vêm
      // na ida única da casca (get_app_bootstrap; cada parte é exatamente o que
      // a RPC devolveria). Medido na prévia de rede: eram 2 pedidos só para
      // isto. Se a ida falhar, ou em qualquer conferência depois (compra,
      // login manual), valem as duas RPCs abaixo, como sempre.
      const [bootPremium, bootLifetime] = await Promise.all([
        takeBootPart<boolean | null>(id, 'premium'),
        takeBootPart<boolean | null>(id, 'lifetime'),
      ]);
      if (bootPremium && bootLifetime) {
        setIsPremium(bootPremium.value || false);
        setIsLifetimePremium(bootLifetime.value || false);
        return;
      }

      const [premiumResult, lifetimeResult] = await Promise.all([
        supabase.rpc('get_user_premium_status', { user_id_input: id }),
        supabase.rpc('is_lifetime_premium', { user_id_input: id })
      ]);

      if (premiumResult.error) {
        console.error('Error getting premium status:', premiumResult.error);
      } else {
        const isPremiumUser = premiumResult.data || false;
        setIsPremium(isPremiumUser);
        console.log(`Premium status: ${isPremiumUser ? 'Premium' : 'Free'}`);
      }

      if (lifetimeResult.error) {
        console.error('Error getting lifetime status:', lifetimeResult.error);
      } else {
        const isLifetime = lifetimeResult.data || false;
        setIsLifetimePremium(isLifetime);
        if (isLifetime) {
          console.log('User has LIFETIME premium');
        }
      }
    } catch (error) {
      console.error('Error checking premium status:', error);
      const { data } = await supabase
        .from('profiles')
        .select('plan_type, lifetime_premium')
        .eq('id', id)
        .single();

      setIsPremium(data?.plan_type === 'premium');
      setIsLifetimePremium(data?.lifetime_premium || false);
    }
  };

  async function signIn(
    email: string,
    password: string,
    options: { storeSession: 'localStorage' | 'sessionStorage' } = { storeSession: 'localStorage' }
  ) {
    try {
      setLoading(true);
      console.log("🔑 Auth: Signing in...");
      
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      }, {
        storeSession: options.storeSession
      });

      if (error) throw error;

      if (!data.user.email_confirmed_at) {
        console.log("❌ Auth: Email not verified");
        await supabase.auth.signOut();
        throw new Error('Email not verified');
      }
      
      await refreshSession();
      await checkPremiumStatus();

      return data;
    } catch (error: any) {
      console.error('❌ Auth: Sign in error', error);
      
      if (error.message === 'Invalid login credentials') {
        return { error: { message: 'Invalid email or password' } };
      } else if (error.message !== 'Email not verified') {
        return { error: { message: 'Failed to sign in. Please try again.' } };
      }
      
      throw error;
    } finally {
      setLoading(false);
    }
  }

  async function signUp(email: string, password: string, username: string) {
    try {
      setLoading(true);
      console.log("🔑 Auth: Signing up...", { email, username });

      // Validate username
      if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
        throw new Error('Username must be 3-20 characters and can only contain letters, numbers, and underscores');
      }

      // Check username availability
      const { data: existingUser, error: checkError } = await supabase
        .from('profiles')
        .select('username')
        .eq('username', username)
        .maybeSingle();

      if (checkError) throw checkError;
      if (existingUser) throw new Error('Username is already taken');

      // Create user with metadata
      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            username: username,
            // 02/12/2026: o idioma da tela vai junto para os e-mails do
            // Supabase (supabase/templates/) saírem em inglês para quem usa o
            // site em inglês. Sem ele (contas antigas), saem em português.
            lang: i18n.language?.startsWith('pt') ? 'pt' : 'en',
            // Convite (Poster Jackpot): o banco credita os dois quando o
            // e-mail for confirmado.
            ...(getPendingInvite() ? { invite_code: getPendingInvite() } : {}),
            // De onde veio (08/12/2026; a Sala do Diretor, /diretor/contas): o
            // primeiro ?r= que este navegador viu nos últimos 30 dias.
            origem: 'site',
            ...(getPendingOrigin() ? { origem_ref: getPendingOrigin() } : {})
          },
          emailRedirectTo: `${window.location.origin}/auth?verified=true`
        }
      });

      if (signUpError) {
        if (signUpError.message === 'User already registered') {
          throw new Error('This email is already registered. Please sign in.');
        }
        throw signUpError;
      }

      if (!data.user) throw new Error('Failed to create account');

      console.log("✅ Auth: Sign up successful");
      
      return data;
    } catch (error: any) {
      console.error('❌ Auth: Sign up error', error);
      throw error;
    } finally {
      setLoading(false);
    }
  }

  async function signOut() {
    try {
      setLoading(true);
      console.log("🔑 Auth: Signing out...");
      
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      
      clearAuthState();
      
      console.log("✅ Auth: Sign out successful");
    } catch (error: any) {
      console.error('❌ Auth: Sign out error', error);
      clearAuthState();
    } finally {
      setLoading(false);
    }
  }

  async function refreshSession() {
    try {
      console.log("🔄 Auth: Refreshing session...");
      
      const { data, error } = await supabase.auth.getSession();
      
      if (error) {
        console.error("❌ Auth: Error refreshing session", error);
        if (error.message?.includes('Refresh Token Not Found')) {
          handleSessionError(error);
        }
        return;
      }
      
      if (data.session) {
        adoptSession(data.session);
        await checkPremiumStatus();
        console.log("✅ Auth: Session refreshed successfully");
      } else {
        if (session) {
          console.log("ℹ️ Auth: Session lost during refresh");
          clearAuthState();
        } else {
          console.log("ℹ️ Auth: No session found during refresh");
        }
      }
    } catch (error) {
      console.error("❌ Auth: Error refreshing session", error);
      handleSessionError(error);
    }
  }

  async function resendVerificationEmail(email: string) {
    try {
      setLoading(true);
      console.log("📧 Auth: Resending verification email...");
      
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/auth?verified=true`,
        },
      });

      if (error) {
        throw error;
      }
    } catch (error: any) {
      console.error('❌ Auth: Error sending verification email', error);
      throw error;
    } finally {
      setLoading(false);
    }
  }

  async function resetPassword(email: string) {
    try {
      setLoading(true);
      console.log("🔑 Auth: Sending password reset email...");
      
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (error) throw error;

      console.log("✅ Auth: Password reset email sent");
    } catch (error: any) {
      console.error('❌ Auth: Error sending password reset email', error);
      throw error;
    } finally {
      setLoading(false);
    }
  }

  async function updatePassword(password: string) {
    try {
      setLoading(true);
      console.log("🔑 Auth: Updating password...");
      
      const { error } = await supabase.auth.updateUser({ password });

      if (error) throw error;

      console.log("✅ Auth: Password updated");
    } catch (error: any) {
      console.error('❌ Auth: Error updating password', error);
      throw error;
    } finally {
      setLoading(false);
    }
  }

  // 18/11/2026 (otimização): o valor só muda quando o estado muda (antes era
  // um objeto novo a cada render, para os 65 arquivos que usam useAuth). As
  // funções só leem estado que está nas dependências.
  const value = useMemo(() => ({
    session,
    user,
    loading,
    isPremium,
    isLifetimePremium,
    signIn,
    signUp,
    signOut,
    resendVerificationEmail,
    refreshSession,
    resetPassword,
    updatePassword,
    checkPremiumStatus
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [session, user, loading, isPremium, isLifetimePremium]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  
  return context;
}