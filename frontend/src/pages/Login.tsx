import { useState } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../lib/api';

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const { login } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const from = location.state?.from?.pathname + location.state?.from?.search || '/dashboard';

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const res = await api.post('/auth/login', { email, password });
            login(res.data.token, res.data.user);
            navigate(from, { replace: true });
        } catch (err: any) {
            setError(err.response?.data?.error || 'Login failed');
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center p-4">
            <div className="glass-panel p-8 w-full max-w-md">
                <h2 className="text-3xl font-bold text-center mb-6">Welcome Back</h2>
                {error && <div className="bg-red-500/20 border border-red-500/50 text-red-100 p-3 rounded-lg mb-6">{error}</div>}

                <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-400 mb-1">Email</label>
                        <input type="email" value={email} onChange={e => setEmail(e.target.value)} className="input-field" required />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-slate-400 mb-1">Password</label>
                        <input type="password" value={password} onChange={e => setPassword(e.target.value)} className="input-field" required />
                    </div>
                    <button type="submit" className="btn-primary w-full py-3 mt-4">Sign In</button>
                </form>

                <p className="mt-6 text-center text-slate-400 text-sm">
                    Don't have an account? <Link to="/register" className="text-primary hover:text-blue-400 transition-colors">Register here</Link>
                </p>
            </div>
        </div>
    );
}
