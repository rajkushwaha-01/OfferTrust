import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, Info, ShieldCheck } from 'lucide-react';
import BrandMark from '../../components/BrandMark';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../services/api';
import { getHomePathForRole } from '../../utils/roles';

const REGISTER_ROLES = [
  {
    id: 'candidate',
    label: 'Candidate',
    emailLabel: 'Personal or Academic Email',
    note: 'Upload and verify received offer letters, inspect AI fraud reports, and control consent.',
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
  {
    id: 'placement_coordinator',
    label: 'Placement',
    emailLabel: 'Institutional Email',
    note: 'View anonymized company-wise and branch-wise placement statistics without accessing individual offers.',
  },
];

export default function RegisterPage() {
  const { register } = useAuth();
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
  const [department, setDepartment] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const activeRoleMeta = REGISTER_ROLES.find((r) => r.id === role) || REGISTER_ROLES[0];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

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
        ...(role === 'placement_coordinator' && {
          collegeName,
          department,
        }),
      };

      const user = await register(payload);
      navigate(getHomePathForRole(user.role), { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to create account'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#171717] flex flex-col justify-between">
      <header className="w-full h-14 border-b border-[#E5E5E5] flex items-center justify-between px-4 sm:px-8">
        <BrandMark to="/" />
        <Link
          to="/login"
          className="text-xs font-medium text-[#737373] hover:text-[#171717] transition-colors"
        >
          Sign In
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-[500px] bg-white border border-[#E5E5E5] rounded p-6 sm:p-8">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-7 h-7 bg-[#F97316] rounded flex items-center justify-center text-white">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <span className="text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded text-[#737373]">
              Account Onboarding
            </span>
          </div>

          <h1 className="text-xl font-semibold text-[#171717] tracking-tight">
            Create your OfferTrust account
          </h1>
          <p className="text-[13px] text-[#737373] mt-1">
            Select your role to configure permissions and workspace tools.
          </p>

          {/* Segmented Role Tabs */}
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-[#FAFAFA] border border-[#E5E5E5] rounded">
            {REGISTER_ROLES.map((item) => {
              const active = item.id === role;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setRole(item.id);
                    setError('');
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
            <div className="mt-4 p-3 bg-[#FEF2F2] border border-[#FECACA] rounded flex items-start gap-2 text-xs text-[#DC2626]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#171717] mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316] focus:ring-1 focus:ring-[#F97316]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#171717] mb-1.5">
                {activeRoleMeta.emailLabel}
              </label>
              <input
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
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    College / University
                  </label>
                  <input
                    type="text"
                    value={collegeName}
                    onChange={(e) => setCollegeName(e.target.value)}
                    placeholder="Institute of Technology"
                    className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    Branch / Department
                  </label>
                  <input
                    type="text"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="Computer Science"
                    className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    Roll Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={rollNumber}
                    onChange={(e) => setRollNumber(e.target.value)}
                    placeholder="CS2026-042"
                    className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    Graduation Year
                  </label>
                  <input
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
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    Company Name
                  </label>
                  <input
                    type="text"
                    value={requestedCompanyName}
                    onChange={(e) => setRequestedCompanyName(e.target.value)}
                    placeholder="Acme Systems Pvt Ltd"
                    className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    Designation
                  </label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder={role === 'hr' ? 'Talent Acquisition Lead' : 'VP People'}
                    className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
              </div>
            )}

            {role === 'placement_coordinator' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    Institution Name
                  </label>
                  <input
                    type="text"
                    value={collegeName}
                    onChange={(e) => setCollegeName(e.target.value)}
                    placeholder="National Engineering College"
                    className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#171717] mb-1.5">
                    Placement Cell / Dept
                  </label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Training & Placement"
                    className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#171717] mb-1.5">
                  Password (min 8 chars)
                </label>
                <div className="relative flex items-center">
                  <input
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
                <label className="block text-xs font-medium text-[#171717] mb-1.5">
                  Confirm Password
                </label>
                <input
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
              className="w-full h-9 bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-[13px] font-medium rounded transition-colors flex items-center justify-center gap-1.5"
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
