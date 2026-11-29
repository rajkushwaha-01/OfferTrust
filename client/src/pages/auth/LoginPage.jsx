import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, QrCode } from 'lucide-react';
import BrandMark from '../../components/BrandMark';
import SkipLink from '../../components/SkipLink';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../services/api';
import { resendEmailVerification } from '../../services/authService';
import { getHomePathForRole } from '../../utils/roles';

export default function LoginPage() {
  const { login, refreshUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [verificationNotice, setVerificationNotice] = useState('');
  const [verificationEmail, setVerificationEmail] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setVerificationNotice('');
    setSubmitting(true);

    try {
      const user = await login({ email, password });
      if (user.role === 'candidate' && !user.emailVerified) {
        setVerificationEmail(user.email);
        setVerificationNotice('You are signed in, but must verify this email to access offers addressed to you.');
        return;
      }
      const redirectTo =
        location.state?.from?.pathname || getHomePathForRole(user.role);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid email or password'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setSubmitting(true);
    setError('');
    try {
      await resendEmailVerification(verificationEmail);
      setVerificationNotice('If the account is still unverified, a new link has been sent.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to resend verification email'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckVerification = async () => {
    const user = await refreshUser();
    if (user?.emailVerified) {
      navigate(getHomePathForRole(user.role), { replace: true });
    } else {
      setError('Email is not verified yet. Open the link in your inbox, then try again.');
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#171717] flex flex-col justify-between">
      <SkipLink />
      <header className="w-full h-14 border-b border-[#E5E5E5] flex items-center justify-between px-4 sm:px-8">
        <BrandMark to="/" />
        <Link
          to="/verify"
          className="text-xs font-medium text-[#737373] hover:text-[#171717] transition-colors"
        >
          Public Verification
        </Link>
      </header>

      <main id="main-content" className="flex-1 flex items-center justify-center p-4 sm:p-6">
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

          {error && (
            <div id="login-error" role="alert" aria-live="assertive" className="mt-4 p-3 bg-[#FEF2F2] border border-[#FECACA] rounded flex items-start gap-2 text-xs text-[#B91C1C]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {verificationNotice && (
            <div role="status" aria-live="polite" className="mt-4 p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded text-xs text-[#166534]">
              <p>{verificationNotice}</p>
              <div className="mt-3 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={submitting}
                  className="font-medium underline underline-offset-2 disabled:opacity-60"
                >
                  Resend verification email
                </button>
                <button
                  type="button"
                  onClick={handleCheckVerification}
                  className="font-medium underline underline-offset-2"
                >
                  I verified my email
                </button>
              </div>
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
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'login-error' : undefined}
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
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? 'login-error' : undefined}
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
              className="w-full h-9 bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 text-white text-[13px] font-medium rounded transition-colors flex items-center justify-center gap-1.5"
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
        </div>
      </main>
    </div>
  );
}
