import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../lib/api';
import Navbar from '../components/Navbar';
import { Users, Receipt } from 'lucide-react';

export default function GroupDetails() {
    const { groupId } = useParams();
    const [group, setGroup] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const fetchGroup = async () => {
            try {
                const res = await api.get(`/groups/${groupId}`);
                setGroup(res.data);
            } catch (err) {
                console.error("Failed to load group", err);
            } finally {
                setIsLoading(false);
            }
        };
        fetchGroup();
    }, [groupId]);

    if (isLoading) return <div className="p-8 text-center text-slate-400">Loading group...</div>;
    if (!group) return <div className="p-8 text-center text-red-400">Group not found.</div>;

    return (
        <div className="min-h-screen bg-background">
            <Navbar />

            <main className="max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
                <header className="glass-panel p-6">
                    <div className="flex justify-between items-start">
                        <div>
                            <h1 className="text-3xl font-bold text-slate-100">{group.name}</h1>
                            <p className="text-slate-400 mt-2">{group.description}</p>
                        </div>
                        <div className="flex space-x-3">
                            <Link to={`/import?groupId=${groupId}`} className="btn-secondary flex items-center space-x-2">
                                <span>Import CSV</span>
                            </Link>
                            <Link to={`/balances?groupId=${groupId}`} className="btn-primary flex items-center space-x-2">
                                <span>View Balances</span>
                            </Link>
                        </div>
                    </div>
                </header>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Members List */}
                    <div className="glass-panel p-6 flex flex-col h-full">
                        <div className="flex items-center space-x-2 mb-4">
                            <Users className="text-primary" size={20} />
                            <h2 className="text-xl font-semibold text-slate-200">Members</h2>
                        </div>
                        <div className="space-y-3 flex-1">
                            {group.members?.map((m: any) => (
                                <div key={m.id} className="flex justify-between items-center bg-slate-800/50 p-3 rounded-lg border border-slate-700/50">
                                    <span className={`font-medium ${m.leftAt ? 'text-slate-500 line-through' : 'text-slate-300'}`}>
                                        {m.user?.name}
                                    </span>
                                </div>
                            ))}
                        </div>
                        <button className="btn-secondary w-full mt-4 py-2 text-sm">Manage Members</button>
                    </div>

                    {/* Expenses feed */}
                    <div className="glass-panel p-6 col-span-1 lg:col-span-2">
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center space-x-2">
                                <Receipt className="text-accent" size={20} />
                                <h2 className="text-xl font-semibold text-slate-200">Recent Expenses</h2>
                            </div>
                            <button className="btn-primary text-sm px-3 py-1.5">Add Expense</button>
                        </div>

                        <div className="space-y-3">
                            {group.expenses?.length === 0 && (
                                <p className="text-slate-500 text-sm italic">No expenses recorded yet.</p>
                            )}
                            {group.expenses?.map((exp: any) => (
                                <div key={exp.id} className="bg-slate-800/50 p-4 rounded-lg border border-slate-700/50 flex justify-between items-center">
                                    <div>
                                        <p className="font-medium text-slate-200">{exp.description}</p>
                                        <p className="text-xs text-slate-500 mt-1">{new Date(exp.date).toLocaleDateString()} • {exp.splitType}</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="font-bold text-slate-100">{exp.amount} {exp.currency}</p>
                                        <p className="text-xs text-slate-400 mt-1">Paid by user</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
