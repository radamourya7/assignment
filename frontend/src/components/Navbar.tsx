import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LogOut, Activity } from 'lucide-react';

export default function Navbar() {
    const { logout, user } = useAuth();

    return (
        <nav className="sticky top-0 z-50 bg-surface/80 backdrop-blur-lg border-b border-slate-700/50">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex justify-between h-16 items-center">
                    <div className="flex items-center space-x-3">
                        <div className="bg-primary/20 p-2 rounded-lg text-primary">
                            <Activity size={24} />
                        </div>
                        <Link to="/dashboard" className="text-xl font-bold tracking-tight text-white">Spreetrail</Link>
                    </div>

                    <div className="flex items-center space-x-6">
                        <div className="flex flex-col text-right hidden sm:block">
                            <span className="block text-sm font-medium text-slate-200">{user?.name}</span>
                            <span className="block text-xs text-slate-500">{user?.email}</span>
                        </div>
                        <button
                            onClick={logout}
                            className="p-2 text-slate-400 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all"
                            title="Sign out"
                        >
                            <LogOut size={20} />
                        </button>
                    </div>
                </div>
            </div>
        </nav>
    );
}
