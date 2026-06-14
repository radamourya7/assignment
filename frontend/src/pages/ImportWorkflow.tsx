import { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import api from '../lib/api';
import { UploadCloud, AlertTriangle, CheckCircle, ArrowRight } from 'lucide-react';

export default function ImportWorkflow() {
    const { sessionId } = useParams();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();

    const [file, setFile] = useState<File | null>(null);
    const [isUploading, setIsUploading] = useState(false);

    const [sessionData, setSessionData] = useState<any>(null);

    // Step 1: Upload CSV
    const handleUpload = async () => {
        if (!file) return;
        const groupId = searchParams.get('groupId');
        if (!groupId) {
            alert("Group ID is required to import expenses.");
            return;
        }

        setIsUploading(true);
        const formData = new FormData();
        formData.append('csvFile', file);

        try {
            const res = await api.post(`/import/upload/${groupId}`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            navigate(`/import/${res.data.id}`);
        } catch (err: any) {
            alert('Upload failed: ' + (err.response?.data?.error || err.message));
        } finally {
            setIsUploading(false);
        }
    };

    // Step 2: Load Session
    useEffect(() => {
        if (sessionId) {
            api.get(`/import/preview/${sessionId}`)
                .then(res => setSessionData(res.data))
                .catch(err => console.error(err));
        }
    }, [sessionId]);

    const handleCommit = async () => {
        if (!sessionId) return;
        const groupId = sessionData?.groupId || searchParams.get('groupId');
        if (!groupId) {
            alert("Group ID missing. Please go back to dashboard and try again.");
            return;
        }
        try {
            const res = await api.post(`/import/commit/${sessionId}`, { groupId });
            alert(`Committed successfully! Imported ${res.data.importCount} records.`);
            navigate(`/dashboard`); // Later implement explicit report
        } catch (err: any) {
            alert('Commit failed: ' + (err.response?.data?.error || err.message));
            // Reload session just in case
            api.get(`/import/preview/${sessionId}`).then(res => setSessionData(res.data));
        }
    };

    const submitResolution = async (trackingId: string, payload: any) => {
        try {
            await api.put(`/import/review/${trackingId}`, payload);
            // Refresh local session data
            const res = await api.get(`/import/preview/${sessionId}`);
            setSessionData(res.data);
        } catch (err: any) {
            alert('Resolution failed: ' + err.response?.data?.error);
        }
    };

    return (
        <div className="min-h-screen bg-background">
            <Navbar />

            <main className="max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">

                {!sessionId ? (
                    // UPLOAD STAGE
                    <div className="glass-panel p-8 text-center space-y-6">
                        <h1 className="text-3xl font-bold text-slate-100">Upload Expenses CSV</h1>
                        <p className="text-slate-400">Import your group's historical expenses.</p>

                        <div className="border border-dashed border-slate-600 rounded-2xl p-12 hover:border-primary/50 transition-colors bg-slate-900/30">
                            <UploadCloud className="mx-auto h-12 w-12 text-slate-400 mb-4" />
                            <input
                                type="file"
                                accept=".csv"
                                className="hidden"
                                id="csvInput"
                                onChange={e => setFile(e.target.files?.[0] || null)}
                            />
                            <label htmlFor="csvInput" className="btn-secondary cursor-pointer">
                                {file ? file.name : "Select CSV File"}
                            </label>
                        </div>

                        <button onClick={handleUpload} disabled={!file || isUploading} className="btn-primary w-full py-3 disabled:opacity-50">
                            {isUploading ? "Processing..." : "Analyze File"}
                        </button>
                    </div>
                ) : (
                    // REVIEW STAGE
                    <div className="space-y-6">
                        <header className="glass-panel p-6 flex justify-between items-center">
                            <div>
                                <h1 className="text-3xl font-bold text-slate-100">Review Anomalies</h1>
                                <p className="text-slate-400 mt-2">Resolve flags before committing.</p>
                            </div>
                            <button onClick={handleCommit} className="btn-primary flex items-center space-x-2 px-6 py-3">
                                <span>Commit Finalized Rows</span>
                                <ArrowRight size={18} />
                            </button>
                        </header>

                        {(sessionData?.records || []).map((row: any) => {
                            const raw = typeof row.originalRow === 'string' ? JSON.parse(row.originalRow) : row.originalRow;
                            const hasBlocking = row.anomalies.some((a: any) => a.isBlocking);

                            return (
                                <div key={row.id} className={`glass-panel p-6 border-l-4 transition-all ${row.status === 'APPROVED' ? 'border-green-500 opacity-75' :
                                    row.status === 'SKIPPED' ? 'border-slate-600 opacity-50' :
                                        hasBlocking ? 'border-red-500 shadow-lg shadow-red-900/10' : 'border-amber-500'
                                    }`}>
                                    <div className="flex justify-between items-start">
                                        <div className="space-y-4 flex-1">
                                            <div className="flex items-center space-x-3">
                                                {row.status === 'APPROVED' ? <CheckCircle className="text-green-500" /> : <AlertTriangle className={hasBlocking ? "text-red-500" : "text-amber-500"} />}
                                                <h3 className="font-bold text-slate-200">Row {row.csvRowNumber} • {row.status}</h3>
                                            </div>

                                            {/* Original Data Preview */}
                                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs bg-slate-900/50 p-3 rounded-lg border border-slate-800">
                                                <div><span className="text-slate-500 block">Date</span> <span className="text-slate-300">{raw.date}</span></div>
                                                <div><span className="text-slate-500 block">Description</span> <span className="text-slate-300 line-clamp-1">{raw.description}</span></div>
                                                <div><span className="text-slate-500 block">Amount</span> <span className="text-slate-300 font-mono font-bold">{raw.amount} {raw.currency}</span></div>
                                                {raw.currency?.toUpperCase() !== 'INR' && (typeof row.exchangeRateOverride === 'number' || raw.exchangeRateOverride) && (
                                                    <div>
                                                        <span className="text-slate-500 block">Est. INR</span>
                                                        <span className="text-green-400 font-mono font-bold">
                                                            {(parseFloat(raw.amount) * (row.exchangeRateOverride || raw.exchangeRateOverride)).toFixed(2)}
                                                        </span>
                                                    </div>
                                                )}
                                                <div><span className="text-slate-500 block">Payer</span> <span className="text-slate-300">{raw.paid_by}</span></div>
                                            </div>

                                            {/* Anomalies List */}
                                            <div className="flex flex-wrap gap-2">
                                                {row.anomalies.map((a: any, idx: number) => (
                                                    <span key={idx} className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${a.isBlocking ? 'bg-red-500/10 text-red-400 border border-red-500/20' : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                                                        }`}>
                                                        {a.type.replace(/_/g, ' ')}: {a.details}
                                                    </span>
                                                ))}
                                                {row.anomalies.length === 0 && row.status === 'APPROVED' && (
                                                    <span className="text-slate-500 text-xs italic">No anomalies detected.</span>
                                                )}
                                            </div>
                                        </div>

                                        {/* Actions */}
                                        <div className="flex flex-col space-y-2 ml-4 min-w-[140px]">
                                            {row.status === 'PENDING_REVIEW' && (
                                                <>
                                                    {/* Auto-fix Suggestions */}
                                                    {row.anomalies.map((a: any, idx: number) => {
                                                        const suggestion = a.details.match(/Did you mean ([\w\s]+)\?/);
                                                        const rateSuggest = a.details.match(/Suggested rate: ([\d\.]+)/);

                                                        if (suggestion) {
                                                            const suggestedName = suggestion[1];
                                                            const isPayer = a.type === 'UNKNOWN_PARTICIPANT' && a.details.toLowerCase().includes('payer');
                                                            return (
                                                                <button
                                                                    key={idx}
                                                                    onClick={() => submitResolution(row.id, {
                                                                        status: 'APPROVED',
                                                                        metadata: isPayer ? { paid_by: suggestedName } : { split_with: suggestedName },
                                                                        resolutionReason: `Auto-fixed name to ${suggestedName}`
                                                                    })}
                                                                    className="bg-primary/20 text-primary px-3 py-2 rounded text-xs border border-primary/30 hover:bg-primary/30"
                                                                >
                                                                    Fix as {suggestedName}
                                                                </button>
                                                            );
                                                        }

                                                        if (rateSuggest) {
                                                            const rate = parseFloat(rateSuggest[1]);
                                                            return (
                                                                <button
                                                                    key={idx}
                                                                    onClick={() => submitResolution(row.id, {
                                                                        status: 'APPROVED',
                                                                        exchangeRateOverride: rate,
                                                                        resolutionReason: `Used suggested rate: ${rate}`
                                                                    })}
                                                                    className="bg-primary/20 text-primary px-3 py-2 rounded text-xs border border-primary/30 hover:bg-primary/30"
                                                                >
                                                                    Use Rate {rate}
                                                                </button>
                                                            );
                                                        }
                                                        return null;
                                                    })}

                                                    <button
                                                        onClick={() => {
                                                            const rate = prompt("Enter manual exchange rate (optional)?");
                                                            submitResolution(row.id, {
                                                                status: 'APPROVED',
                                                                exchangeRateOverride: rate ? parseFloat(rate) : undefined,
                                                                resolutionReason: 'Manual approval'
                                                            });
                                                        }}
                                                        className="btn-primary py-2 text-sm"
                                                    >
                                                        Approve
                                                    </button>
                                                    <button
                                                        onClick={() => submitResolution(row.id, { status: 'SKIPPED', resolutionReason: 'User explicit skip' })}
                                                        className="btn-secondary py-2 text-sm"
                                                    >
                                                        Skip Row
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                    {row.resolutionReason && (
                                        <p className="mt-4 text-xs text-slate-500 italic border-t border-slate-800 pt-3">
                                            Note: {row.resolutionReason}
                                        </p>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </main>
        </div>
    );
}
