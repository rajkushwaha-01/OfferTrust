import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, Info } from 'lucide-react';
import BrandMark from '../../components/BrandMark';
import SkipLink from '../../components/SkipLink';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../services/api';
import { resendEmailVerification } from '../../services/authService';
import { getHomePathForRole } from '../../utils/roles';

const REGISTER_ROLES = [
  {
    id: 'candidate',
    label: 'Candidate',
    emailLabel: 'Personal or Academic Email',
    note: 'Verify your email to access offers addressed to you, then upload offers, inspect reports, and control consent.',
  },
  {
    id: 'hr',
    label: 'HR',
    emailLabel: 'Official Company Email',
    note: 'Issue official QR-enabled offers and request consented candidate data once approved by a Company Admin.',
  },
  {
    id: 'company_admin',
    label: 'Company Admin',
    emailLabel: 'Company Admin Email',
    note: 'Register and verify your organization, approve HR users, and monitor company offers.',
  },
];

export default function RegisterPage() {
  const { register, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState('candidate');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Contextual fields
  const [collegeName, setCollegeName] = useState('');
  const [branch, setBranch] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [graduationYear, setGraduationYear] = useState('');
  const [requestedCompanyName, setRequestedCompanyName] = useState('');
  const [designation, setDesignation] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [registeredCandidateEmail, setRegisteredCandidateEmail] = useState('');

  const activeRoleMeta = REGISTER_ROLES.find((r) => r.id === role) || REGISTER_ROLES[0];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters long');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name,
        email,
        password,
        role,
        ...(role === 'candidate' && {
          collegeName,
          branch,
          rollNumber,
          graduationYear: graduationYear ? Number(graduationYear) : null,
        }),
        ...((role === 'hr' || role === 'company_admin') && {
          requestedCompanyName,
          designation,
        }),
      };

      const user = await register(payload);
      if (user.role === 'candidate' && !user.emailVerified) {
        setRegisteredCandidateEmail(user.email);
        setSuccessMessage(`We sent a verification link to ${user.email}. Verify it before accessing offers addressed to you.`);
        return;
      }
      navigate(getHomePathForRole(user.role), { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to create account'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setSubmitting(true);
    setError('');
    try {
      await resendEmailVerification(registeredCandidateEmail);
      setSuccessMessage('If the account is still unverified, a new link has been sent.');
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
          to="/login"
          className="text-xs font-medium text-[#737373] hover:text-[#171717] transition-colors"
        >
          Sign In
        </Link>
      </header>

      <main id="main-content" className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-[500px] bg-white border border-[#E5E5E5] rounded p-6 sm:p-8">
          <h1 className="text-xl font-semibold text-[#171717] tracking-tight">
            Create your OfferTrust account
          </h1>
          <p className="text-[13px] text-[#737373] mt-1">
            Select a role to configure your account.
          </p>

          {/* Segmented Role Tabs */}
          <div role="group" aria-label="Select account role" className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-[#FAFAFA] border border-[#E5E5E5] rounded">
            {REGISTER_ROLES.map((item) => {
              const active = item.id === role;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setRole(item.id);
                    setError('');
                    setSuccessMessage('');
                  }}
                  className={`py-1.5 px-2 text-xs font-medium rounded transition-colors ${
                    active
                      ? 'bg-white text-[#171717] border border-[#E5E5E5]'
                      : 'text-[#737373] hover:text-[#171717] border border-transparent'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Role Context Note */}
          <div className="mt-3 p-3 bg-[#FAFAFA] border border-[#E5E5E5] rounded flex items-start gap-2 text-xs text-[#525252]">
            <Info className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
            <span>{activeRoleMeta.note}</span>
          </div>

          {error && (
            <div id="register-error" role="alert" aria-live="assertive" className="mt-4 p-3 bg-[#FEF2F2] border border-[#FECACA] rounded flex items-start gap-2 text-xs text-[#B91C1C]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div role="status" aria-live="polite" className="mt-4 p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded text-xs text-[#166534]">
              <p>{successMessage}</p>
              {registeredCandidateEmail && (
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
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="register-name" className="block text-xs font-medium text-[#171717] mb-1.5">
                Full Name
              </label>
              <input
                id="register-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name"
                className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316] focus:ring-1 focus:ring-[#F97316]"
              />
            </div>

            <div>
              <label htmlFor="register-email" className="block text-xs font-medium text-[#171717] mb-1.5">
                {activeRoleMeta.emailLabel}
              </label>
              <input
                id="register-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@domain.com"
                className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316] focus:ring-1 focus:ring-[#F97316]"
              />
            </div>

            {/* Contextual Fields */}
            {role === 'candidate' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="register-college" className="block text-xs font-medium text-[#171717] mb-1.5">
                    College / University
                  </label>
                  <input
                    id="register-college"
                    type="text"
                    value={collegeName}
                    onChange={(e) => setCollegeName(e.target.value)}
                    placeholder="Institute of Technology"
                    className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
                <div>
                  <label htmlFor="register-branch" className="block text-xs font-medium text-[#171717] mb-1.5">
                    Branch / Department
                  </label>
                  <input
                    id="register-branch"
                    type="text"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="Computer Science"
                    className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
                <div>
                  <label htmlFor="register-roll" className="block text-xs font-medium text-[#171717] mb-1.5">
                    Roll Number (Optional)
                  </label>
                  <input
                    id="register-roll"
                    type="text"
                    value={rollNumber}
                    onChange={(e) => setRollNumber(e.target.value)}
                    placeholder="CS2026-042"
                    className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
                <div>
                  <label htmlFor="register-graduation-year" className="block text-xs font-medium text-[#171717] mb-1.5">
                    Graduation Year
                  </label>
                  <input
                    id="register-graduation-year"
                    type="number"
                    min="1990"
                    max="2035"
                    value={graduationYear}
                    onChange={(e) => setGraduationYear(e.target.value)}
                    placeholder="2026"
                    className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
              </div>
            )}

            {(role === 'hr' || role === 'company_admin') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="register-company" className="block text-xs font-medium text-[#171717] mb-1.5">
                    Company Name
                  </label>
                  <input
                    id="register-company"
                    type="text"
                    value={requestedCompanyName}
                    onChange={(e) => setRequestedCompanyName(e.target.value)}
                    placeholder="Company name"
                    className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
                <div>
                  <label htmlFor="register-designation" className="block text-xs font-medium text-[#171717] mb-1.5">
                    Designation
                  </label>
                  <input
                    id="register-designation"
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder={role === 'hr' ? 'Talent Acquisition Lead' : 'VP People'}
                    className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="register-password" className="block text-xs font-medium text-[#171717] mb-1.5">
                  Password (min 8 chars)
                </label>
                <div className="relative flex items-center">
                  <input
                    id="register-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-9 pl-3 pr-9 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 text-[#737373] hover:text-[#171717]"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="register-confirm-password" className="block text-xs font-medium text-[#171717] mb-1.5">
                  Confirm Password
                </label>
                <input
                  id="register-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-9 bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 text-white text-[13px] font-medium rounded transition-colors flex items-center justify-center gap-1.5"
            >
              <span>{submitting ? 'Creating account...' : 'Create Account'}</span>
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#E5E5E5] text-center">
            <p className="text-xs text-[#737373]">
              Already have an account?{' '}
              <Link
                to="/login"
                className="font-medium text-[#171717] hover:underline underline-offset-2"
              >
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
