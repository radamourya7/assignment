import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import api from '../lib/api';
import { ArrowRight, Activity, CheckCircle } from 'lucide-react';

export default function BalancesDashboard() {
    const [searchParams] = useSearchParams();
    const groupId = searchParams.get('groupId');
    const [balanceData, setBalanceData] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [viewMode, setViewMode] = useState<'aisha' | 'rohan'>('aisha');

    useEffect(() => {
        if (!groupId) return;
        api.get(`/groups/${groupId}/balances`)
            .then(res => setBalanceData(res.data))
            .catch(err => console.error(err))
            .finally(() => setIsLoading(false));
    }, [groupId]);

    if (!groupId) return <div className="p-8 text-center bg-background text-red-400 min-h-screen">Missing Group ID</div>;
    if (isLoading) return <div className="p-8 text-center bg-background text-slate-400 min-h-screen">Calculating global balances...</div>;

    const debts = balanceData?.debts || [];
    const explanation = balanceData?.explanation || [];

    return (
        <div className="min-h-screen bg-background">
            <Navbar />

            <main className="max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
                <header className="glass-panel p-6 flex flex-col sm:flex-row justify-between sm:items-end space-y-4 sm:space-y-0">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-100">Balance Engine</h1>
                        <p className="text-slate-400 mt-2">Audit-first settlement resolutions.</p>
                    </div>
                    <div className="flex bg-slate-900 rounded-lg p-1 border border-slate-700">
                        <button
                            onClick={() => setViewMode('aisha')}
                            className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${viewMode === 'aisha' ? 'bg-primary text-white shadow-md' : 'text-slate-400 hover:text-slate-200'}`}
                        >
                            Aisha's View (Who Pays Whom)
                        </button>
                        <button
                            onClick={() => setViewMode('rohan')}
                            className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${viewMode === 'rohan' ? 'bg-primary text-white shadow-md' : 'text-slate-400 hover:text-slate-200'}`}
                        >
                            Rohan's View (Explainability Audit)
                        </button>
                    </div>
                </header>

                {viewMode === 'aisha' ? (
                    <div className="glass-panel p-8">
                        <div className="flex items-center space-x-3 mb-6">
                            <CheckCircle className="text-green-400" />
                            <h2 className="text-2xl font-semibold text-slate-200">Settlement Recommendations</h2>
                        </div>
                        {debts.length === 0 ? (
                            <p className="text-slate-500 italic text-center py-8">Everyone is fully settled up! No debts to display.</p>
                        ) : (
                            <div className="grid gap-4 md:grid-cols-2">
                                {debts.map((debt: any, index: number) => (
                                    <div key={index} className="bg-slate-800/50 border border-slate-700 rounded-xl p-5 flex items-center justify-between">
                                        <div className="flex flex-col text-center w-1/3">
                                            <span className="text-xs text-slate-500 uppercase tracking-wider mb-1">From</span>
                                            <span className="font-semibold text-lg text-rose-400">{debt.from}</span>
                                        </div>
                                        <div className="flex flex-col items-center justify-center w-1/3">
                                            <span className="font-mono text-xl font-bold text-slate-100">₹{debt.amount.toFixed(2)}</span>
                                            <ArrowRight className="text-slate-500 mt-1" size={20} />
                                        </div>
                                        <div className="flex flex-col text-center w-1/3">
                                            <span className="text-xs text-slate-500 uppercase tracking-wider mb-1">To</span>
                                            <span className="font-semibold text-lg text-green-400">{debt.to}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="flex items-center space-x-3 px-2">
                            <Activity className="text-blue-400" />
                            <h2 className="text-2xl font-semibold text-slate-200">Historical Audit Trace</h2>
                        </div>

                        {explanation.length === 0 ? (
                            <div className="glass-panel p-8 text-center text-slate-500 italic">No ledger history.</div>
                        ) : (
                            explanation.map((log: any, i: number) => (
                                <div key={i} className="glass-panel p-6 border-l-4 border-primary">
                                    <div className="flex justify-between items-start mb-4">
                                        <div>
                                            <h3 className="font-bold text-lg text-slate-200">{log.userId}</h3>
                                            <p className="text-sm text-slate-500 font-mono mt-1">Net Balance: <span className={log.netBalance >= 0 ? "text-green-400" : "text-rose-400"}>{log.netBalance.toFixed(2)}</span> INR</p>
                                        </div>
                                    </div>
                                    <div className="bg-slate-900/50 rounded-lg p-4 font-mono text-sm space-y-2 border border-slate-800">
                                        {log.history.map((stmt: string, j: number) => (
                                            <div key={j} className="flex items-start space-x-2 text-slate-300">
                                                <span className="text-slate-600 mt-0.5">›</span>
                                                <span className="leading-relaxed">{stmt}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                )}
            </main>
        </div>
    );
}
