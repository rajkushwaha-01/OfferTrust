import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  FileSearch,
  Fingerprint,
  Lock,
  QrCode,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import BrandMark from '../../components/BrandMark';
import { useAuth } from '../../context/AuthContext';
import { getHomePathForRole } from '../../utils/roles';

const CAPABILITIES = [
  {
    icon: Fingerprint,
    tag: 'SHA-256 Hashing',
    title: 'Cryptographic Integrity',
    description:
      'Every issued or uploaded offer document receives a deterministic SHA-256 fingerprint for exact tamper detection.',
  },
  {
    icon: FileSearch,
    tag: 'Gemini Multimodal',
    title: 'AI Fraud Analysis',
    description:
      'Extracts structured compensation, signatory, and HR contact fields while flagging fee demands and domain anomalies.',
  },
  {
    icon: Users,
    tag: 'Collision Checks',
    title: 'Duplicate Detection',
    description:
      'Detects exact document matches, reused Offer IDs, and parallel offer anomalies without leaking confidential peer data.',
  },
  {
    icon: Lock,
    tag: 'Field-Level Control',
    title: 'Consent Engine',
    description:
      'Candidates govern per-offer visibility, approve or deny HR access requests, and revoke permissions instantly.',
  },
];

const ROLES_OVERVIEW = [
  {
    role: 'Candidates',
    summary:
      'Upload offer letters, inspect explainable fraud scores, compare terms, and control who accesses your offer fields.',
  },
  {
    role: 'HR Teams',
    summary:
      'Issue tamper-evident PDF offers with embedded QR codes, verify candidate documents, and request consented access.',
  },
  {
    role: 'Companies',
    summary:
      'Verify official corporate domains, onboard and approve HR recruiters, and audit every offer issued under your brand.',
  },
  {
    role: 'Placement Cells',
    summary:
      'Track aggregated company-wise and branch-wise placement outcomes with strict privacy thresholds.',
  },
];

export default function LandingPage() {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const [offerId, setOfferId] = useState('');

  const handleQuickVerify = (e) => {
    e.preventDefault();
    const trimmed = offerId.trim();
    if (!trimmed) return;
    navigate(`/verify/${encodeURIComponent(trimmed)}`);
  };

  return (
    <div className="min-h-screen bg-white text-[#171717] flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E5E5E5]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <BrandMark to="/" />

          <nav className="hidden md:flex items-center gap-6 text-[13px] text-[#737373]">
            <Link to="/verify" className="hover:text-[#171717] transition-colors">
              Verify Offer
            </Link>
            <a href="#capabilities" className="hover:text-[#171717] transition-colors">
              Capabilities
            </a>
            <a href="#roles" className="hover:text-[#171717] transition-colors">
              Roles
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {isAuthenticated ? (
              <Link
                to={getHomePathForRole(user?.role)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-medium rounded transition-colors"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-3 py-1.5 text-xs font-medium text-[#171717] border border-[#E5E5E5] hover:bg-[#FAFAFA] rounded transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#F97316] hover:bg-[#EA580C] rounded transition-colors"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="flex-1">
        <section className="max-w-4xl mx-auto px-4 sm:px-6 pt-16 pb-14 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded border border-[#E5E5E5] bg-[#FAFAFA] text-[11px] font-mono text-[#737373]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
            <span>Cryptographic Offer Verification &amp; Consent Platform</span>
          </div>

          <h1 className="mt-6 text-3xl sm:text-5xl font-semibold tracking-tight text-[#171717] leading-[1.15]">
            Verify every job offer before you commit.
          </h1>

          <p className="mt-4 text-sm sm:text-base text-[#737373] max-w-2xl mx-auto leading-relaxed">
            OfferTrust combines SHA-256 document hashing, QR-based public verification,
            AI-powered fraud analysis, and candidate-controlled consent sharing in one
            tamper-evident workflow.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/verify"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-medium rounded transition-colors"
            >
              <QrCode className="w-4 h-4" />
              <span>Verify an Offer</span>
            </Link>
            <Link
              to={isAuthenticated ? getHomePathForRole(user?.role) : '/login'}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-white hover:bg-[#FAFAFA] text-[#171717] border border-[#E5E5E5] text-sm font-medium rounded transition-colors"
            >
              <span>{isAuthenticated ? 'Go to Dashboard' : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Quick Offer ID Check */}
          <form
            onSubmit={handleQuickVerify}
            className="mt-10 max-w-xl mx-auto p-1.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded flex items-center gap-2"
          >
            <Search className="w-4 h-4 text-[#737373] ml-2.5 shrink-0" />
            <input
              type="text"
              value={offerId}
              onChange={(e) => setOfferId(e.target.value)}
              placeholder="Enter Offer ID (e.g. OT-2026-849201)"
              className="flex-1 bg-transparent text-xs font-mono text-[#171717] placeholder-[#737373] px-1 py-2 outline-none"
            />
            <button
              type="submit"
              className="px-3.5 py-2 bg-[#171717] hover:bg-[#262626] text-white text-xs font-medium rounded transition-colors shrink-0"
            >
              Instant Check
            </button>
          </form>
          <p className="mt-2.5 text-[11px] text-[#737373]">
            Public verification displays only issuing company, verification status, and issue date.
          </p>
        </section>

        {/* Capabilities */}
        <section id="capabilities" className="border-t border-[#E5E5E5] bg-white py-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="mb-8">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#737373]">
                Core Infrastructure
              </span>
              <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#171717]">
                Built for verifiable hiring trust
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {CAPABILITIES.map((cap) => {
                const Icon = cap.icon;
                return (
                  <div
                    key={cap.title}
                    className="p-5 bg-white border border-[#E5E5E5] rounded flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <Icon className="w-4 h-4 text-[#F97316]" strokeWidth={1.8} />
                        <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded text-[#737373]">
                          {cap.tag}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-[#171717]">{cap.title}</h3>
                      <p className="mt-1.5 text-xs text-[#737373] leading-relaxed">
                        {cap.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Stakeholder Roles */}
        <section id="roles" className="border-t border-[#E5E5E5] bg-[#FAFAFA] py-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#737373]">
                  Role Portals
                </span>
                <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#171717]">
                  Strict role isolation across the offer lifecycle
                </h2>
              </div>
              <Link
                to="/register"
                className="text-xs font-medium text-[#171717] hover:text-[#F97316] inline-flex items-center gap-1"
              >
                <span>Create an account</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {ROLES_OVERVIEW.map((item) => (
                <div
                  key={item.role}
                  className="p-5 bg-white border border-[#E5E5E5] rounded"
                >
                  <div className="flex items-center gap-2 mb-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                    <h3 className="text-sm font-semibold text-[#171717]">{item.role}</h3>
                  </div>
                  <p className="text-xs text-[#737373] leading-relaxed">{item.summary}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E5E5E5] bg-white py-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#737373]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#171717]" />
            <span>OfferTrust — Tamper-Evident Offer Verification</span>
          </div>
          <div className="flex items-center gap-4 font-mono text-[11px]">
            <Link to="/verify" className="hover:text-[#171717]">
              Public Verify
            </Link>
            <Link to="/login" className="hover:text-[#171717]">
              Sign In
            </Link>
            <Link to="/register" className="hover:text-[#171717]">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
