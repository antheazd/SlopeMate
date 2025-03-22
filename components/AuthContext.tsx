import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase, getUserDataFromCache, saveUserDataToCache, clearUserCache, CachedUserData } from '@/utils/supabase/client';
import { Session, User } from '@supabase/supabase-js';

interface AuthContextType {
  user: User | null;
  userData: CachedUserData | null;
  session: Session | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshUserData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  userData: null,
  session: null,
  loading: true,
  signOut: async () => {},
  refreshUserData: async () => {},
});

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: React.ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<CachedUserData | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchUserData = async (userId: string) => {
    try {
      // Try cache first
      const cachedData = await getUserDataFromCache();
      if (cachedData && cachedData.id === userId) {
        setUserData(cachedData);
      }

      // Fetch fresh data
      const { data: additionalData, error } = await supabase
        .from('additional_user_data')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (!error && additionalData) {
        const freshUserData: CachedUserData = {
          id: userId,
          email: user?.email || '',
          first_name: additionalData.first_name || '',
          last_name: additionalData.last_name || '',
          phone_number: additionalData.phone_number,
          profile_photo_url: additionalData.profile_photo_url,
          map_type: additionalData.map_type,
          show_lifts: additionalData.show_lifts,
          show_slopes: additionalData.show_slopes,
          show_bus_stops: additionalData.show_bus_stops,
          show_parking_lots: additionalData.show_parking_lots,
          show_alerts: additionalData.show_alerts,
          cached_at: new Date().toISOString(),
        };

        setUserData(freshUserData);
        await saveUserDataToCache(freshUserData);
      }
    } catch (error) {
      console.error('Error fetching user data:', error);
    }
  };

  const refreshUserData = async () => {
    if (user) {
      await fetchUserData(user.id);
    }
  };

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
      await clearUserCache();
      setUser(null);
      setUserData(null);
      setSession(null);
    } catch (error) {
      console.error('Error signing out:', error);
      throw error;
    }
  };

  useEffect(() => {
    // Get initial session
    const getInitialSession = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (error) {
          console.error('Error getting session:', error);
        } else {
          setSession(session);
          setUser(session?.user ?? null);
          
          if (session?.user) {
            await fetchUserData(session.user.id);
          }
        }
      } catch (error) {
        console.error('Error in getInitialSession:', error);
      } finally {
        setLoading(false);
      }
    };

    getInitialSession();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {        
        setSession(session);
        setUser(session?.user ?? null);
        
        if (session?.user) {
          await fetchUserData(session.user.id);
        } else {
          setUserData(null);
          await clearUserCache();
        }
        setLoading(false);
      }
    );

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const value: AuthContextType = {
    user,
    userData,
    session,
    loading,
    signOut,
    refreshUserData,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

// Hook that checks if user is authenticated
export const useRequireAuth = () => {
  const { user, loading } = useAuth();
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    if (!loading) {
      setIsAuthenticated(!!user);
    }
  }, [user, loading]);

  return { isAuthenticated, loading };
};