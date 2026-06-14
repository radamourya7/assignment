import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { ReactNode } from 'react';
import api from '../lib/api';
import { useAuth } from './AuthContext';

export type Group = {
    id: string;
    name: string;
    description: string | null;
    createdAt: string;
};

type GroupContextType = {
    groups: Group[];
    isLoading: boolean;
    error: string | null;
    refreshGroups: () => Promise<void>;
};

const GroupContext = createContext<GroupContextType | undefined>(undefined);

export const GroupProvider = ({ children }: { children: ReactNode }) => {
    const { token } = useAuth();
    const [groups, setGroups] = useState<Group[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const refreshGroups = useCallback(async () => {
        if (!token) return;
        setIsLoading(true);
        setError(null);
        try {
            const res = await api.get('/groups');
            setGroups(res.data);
        } catch (err: any) {
            setError(err.response?.data?.error || 'Failed to sync groups');
        } finally {
            setIsLoading(false);
        }
    }, [token]);

    useEffect(() => {
        if (token) refreshGroups();
        else setGroups([]);
    }, [token, refreshGroups]);

    return (
        <GroupContext.Provider value={{ groups, isLoading, error, refreshGroups }}>
            {children}
        </GroupContext.Provider>
    );
};

export const useGroups = () => {
    const context = useContext(GroupContext);
    if (!context) throw new Error('useGroups must be used within GroupProvider');
    return context;
};
