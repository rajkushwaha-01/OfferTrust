import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, QrCode } from 'lucide-react';
import BrandMark from '../../components/BrandMark';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../services/api';
import { getHomePathForRole } from '../../utils/roles';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const user = await login({ email, password });
      const redirectTo =
        location.state?.from?.pathname || getHomePathForRole(user.role);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid email or password'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#171717] flex flex-col justify-between">
      <header className="w-full h-14 border-b border-[#E5E5E5] flex items-center justify-between px-4 sm:px-8">
        <BrandMark to="/" />
        <Link
          to="/verify"
          className="text-xs font-medium text-[#737373] hover:text-[#171717] transition-colors"
        >
          Public Verification
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-[420px] bg-white border border-[#E5E5E5] rounded p-7 sm:p-8">
          <div className="flex items-center gap-2.5 mb-5">
            <div className="w-7 h-7 bg-[#F97316] rounded flex items-center justify-center text-white">
              <Lock className="w-4 h-4" />
            </div>
            <span className="font-semibold tracking-tight text-sm text-[#171717]">
              OfferTrust
            </span>
          </div>

          <h1 className="text-xl font-semibold text-[#171717] tracking-tight">
            Sign in to OfferTrust
          </h1>
          <p className="text-[13px] text-[#737373] mt-1 leading-relaxed">
            Access your role workspace to manage offers, verifications, and consent.
          </p>

          {error && (
            <div className="mt-4 p-3 bg-[#FEF2F2] border border-[#FECACA] rounded flex items-start gap-2 text-xs text-[#DC2626]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-medium text-[#171717] mb-1.5"
              >
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full h-9 px-3 bg-white text-[13px] text-[#171717] placeholder-[#737373] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316] focus:ring-1 focus:ring-[#F97316]"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-[#171717] mb-1.5"
              >
                Password
              </label>
              <div className="relative flex items-center">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full h-9 pl-3 pr-9 bg-white text-[13px] text-[#171717] placeholder-[#737373] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316] focus:ring-1 focus:ring-[#F97316]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label="Toggle password visibility"
                  className="absolute right-2.5 text-[#737373] hover:text-[#171717]"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-9 bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-[13px] font-medium rounded transition-colors flex items-center justify-center gap-1.5"
            >
              <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#E5E5E5] text-center">
            <p className="text-xs text-[#737373]">
              Need an account?{' '}
              <Link
                to="/register"
                className="font-medium text-[#171717] hover:underline underline-offset-2"
              >
                Create an account
              </Link>
            </p>
          </div>

          <div className="mt-3">
            <Link
              to="/verify"
              className="w-full flex items-center justify-between p-2.5 rounded bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-[#E5E5E5] transition-colors"
            >
              <span className="flex items-center gap-2 text-xs font-medium text-[#171717]">
                <QrCode className="w-4 h-4 text-[#16A34A]" />
                <span>Public QR / Offer ID Verification</span>
              </span>
              <span className="text-[11px] font-mono text-[#737373]">Verify →</span>
            </Link>
          </div>

          <p className="mt-5 pt-4 border-t border-[#E5E5E5] text-center text-[11px] font-mono text-[#737373]">
            Protected via httpOnly JWT session cookies
          </p>
        </div>
      </main>
    </div>
  );
}
