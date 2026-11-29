import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  FileSearch,
  Fingerprint,
  Lock,
  QrCode,
  Search,
  ShieldCheck,
} from 'lucide-react';
import BrandMark from '../../components/BrandMark';
import SkipLink from '../../components/SkipLink';
import { useAuth } from '../../context/AuthContext';
import { getHomePathForRole } from '../../utils/roles';

const HOW_IT_WORKS = [
  {
    icon: QrCode,
    title: 'QR & Offer ID Verification',
    description:
      'Official offers embed a QR code linking to /verify/:offerId so anyone can confirm the issuing company, status, and issue date without exposing candidate details.',
  },
  {
    icon: Fingerprint,
    title: 'SHA-256 & Duplicate Checks',
    description:
      'Every issued or uploaded document is hashed with SHA-256 to detect tampering, reused Offer IDs, and duplicate offers.',
  },
  {
    icon: FileSearch,
    title: 'AI Fraud Analysis',
    description:
      'Uploaded PDFs and images are parsed to flag fee demands, free email domains, salary math mismatches, and missing signatories.',
  },
  {
    icon: Lock,
    title: 'Candidate Consent Control',
    description:
      'Candidates choose which offer fields HR teams can view and can revoke access immediately.',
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
      <SkipLink />
      <header className="sticky top-0 z-30 bg-white border-b border-[#E5E5E5]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <BrandMark to="/" />

          <div className="flex items-center gap-2.5">
            <Link
              to="/verify"
              className="px-3 py-1.5 text-xs font-medium text-[#737373] hover:text-[#171717] transition-colors"
            >
              Verify Offer
            </Link>
            <Link
              to="/passport/verify"
              className="px-3 py-1.5 text-xs font-medium text-[#171717] border border-[#E5E5E5] hover:bg-[#FAFAFA] rounded transition-colors"
            >
              Offer Passport
            </Link>
            {isAuthenticated ? (
              <Link
                to={getHomePathForRole(user?.role)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-medium rounded transition-colors"
              >
                <span>Dashboard</span>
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
                  className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#C2410C] hover:bg-[#9A3412] rounded transition-colors"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1">
        <section className="max-w-3xl mx-auto px-4 sm:px-6 pt-14 pb-12 text-center">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#171717]">
            Verify job offers before you commit.
          </h1>

          <p className="mt-3 text-sm sm:text-base text-[#737373] max-w-xl mx-auto leading-relaxed">
            OfferTrust verifies employment offer letters using SHA-256 document hashes,
            public QR lookup, AI fraud signal checks, and consent-based data sharing.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/verify"
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-medium rounded transition-colors"
            >
              <QrCode className="w-4 h-4" />
              <span>Verify an Offer</span>
            </Link>
            <Link
              to={isAuthenticated ? getHomePathForRole(user?.role) : '/login'}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-[#FAFAFA] text-[#171717] border border-[#E5E5E5] text-sm font-medium rounded transition-colors"
            >
              <span>{isAuthenticated ? 'Open Dashboard' : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <form
            onSubmit={handleQuickVerify}
            className="mt-8 max-w-lg mx-auto p-1.5 bg-[#FAFAFA] border border-[#E5E5E5] rounded flex items-center gap-2"
          >
            <Search className="w-4 h-4 text-[#737373] ml-2.5 shrink-0" />
            <label htmlFor="offer-id-input" className="sr-only">
              Offer ID
            </label>
            <input
              id="offer-id-input"
              type="text"
              value={offerId}
              onChange={(e) => setOfferId(e.target.value)}
              placeholder="Enter Offer ID"
              className="flex-1 bg-transparent text-xs font-mono text-[#171717] placeholder-[#737373] px-1 py-2 outline-none"
            />
            <button
              type="submit"
              className="px-3.5 py-2 bg-[#171717] hover:bg-[#262626] text-white text-xs font-medium rounded transition-colors shrink-0"
            >
              Verify
            </button>
          </form>
        </section>

        <section className="border-t border-[#E5E5E5] bg-white py-12">
          <div className="max-w-5xl mx-auto px-4 sm:px-6">
            <h2 className="text-base font-semibold text-[#171717] mb-6">
              How OfferTrust works
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {HOW_IT_WORKS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="p-5 bg-white border border-[#E5E5E5] rounded"
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <Icon className="w-4 h-4 text-[#F97316]" strokeWidth={1.8} />
                      <h3 className="text-sm font-semibold text-[#171717]">
                        {item.title}
                      </h3>
                    </div>
                    <p className="text-xs text-[#737373] leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E5E5E5] bg-white py-5">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#737373]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#171717]" />
            <span>OfferTrust</span>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/verify" className="hover:text-[#171717]">
              Public Verify
            </Link>
            <Link to="/passport/verify" className="hover:text-[#171717]">
              Offer Passport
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
