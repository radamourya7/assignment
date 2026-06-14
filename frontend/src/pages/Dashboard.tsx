import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useGroups } from '../context/GroupContext';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import api from '../lib/api';

export default function Dashboard() {
    const { user } = useAuth();
    const { groups, isLoading, error, refreshGroups } = useGroups();

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [newGroupName, setNewGroupName] = useState('');
    const [newGroupDesc, setNewGroupDesc] = useState('');
    const [isCreating, setIsCreating] = useState(false);

    const handleCreateGroup = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newGroupName) return;
        setIsCreating(true);
        try {
            await api.post('/groups', { name: newGroupName, description: newGroupDesc });
            setNewGroupName('');
            setNewGroupDesc('');
            setIsModalOpen(false);
            refreshGroups();
        } catch (err: any) {
            alert("Failed to create group: " + (err.response?.data?.error || err.message));
        } finally {
            setIsCreating(false);
        }
    };

    return (
        <div className="min-h-screen bg-background relative">
            <Navbar />

            <main className="max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 space-y-8">
                <header className="flex justify-between items-end">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-100">Welcome back, {user?.name}</h1>
                        <p className="text-slate-400 mt-1">Here is your financial overview.</p>
                    </div>
                </header>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="glass-panel p-6 col-span-1 md:col-span-2">
                        <h2 className="text-xl font-semibold mb-4 text-slate-200">Your Groups</h2>
                        {error && <p className="text-red-400 text-sm mb-4">{error}</p>}

                        {isLoading ? (
                            <div className="animate-pulse space-y-4">
                                <div className="h-16 bg-slate-800 rounded-lg"></div>
                                <div className="h-16 bg-slate-800 rounded-lg"></div>
                            </div>
                        ) : groups.length === 0 ? (
                            <div className="text-slate-500 py-8 text-center border border-dashed border-slate-700 rounded-lg text-sm">
                                You aren't part of any groups yet.
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {groups.map(g => (
                                    <Link key={g.id} to={`/groups/${g.id}`} className="block group">
                                        <div className="bg-slate-800/50 border border-slate-700/50 p-4 rounded-xl hover:bg-slate-800 transition-all hover:border-primary/30">
                                            <h3 className="text-lg font-medium text-slate-200 group-hover:text-primary transition-colors">{g.name}</h3>
                                            <p className="text-sm text-slate-400 mt-1 truncate">{g.description || 'No description'}</p>
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="space-y-6">
                        <div className="glass-panel p-6 shadow-2xl relative z-10">
                            <h2 className="text-xl font-semibold mb-4 text-slate-200">Quick Actions</h2>
                            <div className="space-y-3">
                                <button
                                    onClick={() => setIsModalOpen(true)}
                                    className="w-full btn-primary py-2.5"
                                >
                                    Create New Group
                                </button>
                                <button className="w-full btn-secondary py-2.5 text-sm cursor-pointer">Join Existing Group</button>
                            </div>
                        </div>

                        <div className="glass-panel p-6">
                            <h2 className="text-xl font-semibold mb-4 text-slate-200">Recent Imports</h2>
                            <div className="text-slate-500 py-4 text-center text-sm border-t border-slate-800 italic">
                                No recent CSV imports found.
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            {/* Create Group Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setIsModalOpen(false)}></div>
                    <div className="glass-panel p-8 w-full max-w-md relative z-10 space-y-6">
                        <h2 className="text-2xl font-bold text-slate-100">Create New Group</h2>
                        <form onSubmit={handleCreateGroup} className="space-y-4">
                            <div>
                                <label className="block text-sm text-slate-400 mb-1">Group Name</label>
                                <input
                                    className="input-field"
                                    placeholder="e.g. Europe Trip 2024"
                                    value={newGroupName}
                                    onChange={e => setNewGroupName(e.target.value)}
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-sm text-slate-400 mb-1" >Description</label>
                                <textarea
                                    className="input-field min-h-[100px]"
                                    placeholder="Brief description..."
                                    value={newGroupDesc}
                                    onChange={e => setNewGroupDesc(e.target.value)}
                                />
                            </div>
                            <div className="flex space-x-3 pt-2">
                                <button type="button" onClick={() => setIsModalOpen(false)} className="btn-secondary flex-1">Cancel</button>
                                <button type="submit" disabled={isCreating} className="btn-primary flex-1">
                                    {isCreating ? 'Creating...' : 'Create Group'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
