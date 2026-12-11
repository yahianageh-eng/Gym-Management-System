import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Dumbbell, Lock, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Button, ErrorAlert, FormField, Input } from '../components/ui/index.js';

export default function LoginPage() {
  const { isAuthenticated, loading: authLoading, login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!authLoading && isAuthenticated) {
    const target = location.state?.from?.pathname || '/dashboard';
    return <Navigate to={target} replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password) {
      setError('Please enter both your username and password.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await login(username.trim(), password);
      showToast(`Welcome back, ${user.full_name}.`, 'success');
      const target = location.state?.from?.pathname || '/dashboard';
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.message || 'Sign in failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#2563EB] text-white">
            <Dumbbell className="h-5 w-5" strokeWidth={2} />
          </div>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#0F172A]">
            Gym Management System
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Sign in with your staff credentials to continue
          </p>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <ErrorAlert message={error} />

            <FormField label="Username" htmlFor="login-username" required>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                <Input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  placeholder="Enter your username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="pl-9"
                  disabled={submitting}
                />
              </div>
            </FormField>

            <FormField label="Password" htmlFor="login-password" required>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-9"
                  disabled={submitting}
                />
              </div>
            </FormField>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={submitting}
              className="w-full mt-2"
            >
              Sign In
            </Button>
          </form>
        </div>

        <p className="mt-5 text-center text-xs text-[#64748B]">
          Authorized gym staff only. Contact your administrator for account access.
        </p>
      </div>
    </div>
  );
}
