import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Fingerprint,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import StatusBadge from '../../components/StatusBadge';
import { extractErrorMessage } from '../../services/api';
import { checkIssuanceEligibility } from '../../services/offerService';
import IssuedOfferBanner from './IssuedOfferBanner';
import IssueOfferForm from './IssueOfferForm';

export default function IssueOfferPage() {
  const [checking, setChecking] = useState(true);
  const [eligibleCompany, setEligibleCompany] = useState(null);
  const [eligibilityError, setEligibilityError] = useState('');
  const [issuedOffer, setIssuedOffer] = useState(null);
  const [duplicateWarnings, setDuplicateWarnings] = useState([]);

  useEffect(() => {
    let active = true;
    checkIssuanceEligibility()
      .then((res) => {
        if (active) setEligibleCompany(res.company);
      })
      .catch((err) => {
        if (active) {
          setEligibilityError(
            extractErrorMessage(
              err,
              'Your company or HR account is not yet verified to issue offers.'
            )
          );
        }
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (checking) {
    return (
      <div className="py-16 text-center text-xs font-mono text-[#737373]">
        Checking company verification &amp; HR issuance eligibility...
      </div>
    );
  }

  if (!eligibleCompany) {
    return (
      <div className="max-w-xl border border-[#E5E5E5] rounded bg-white p-6 space-y-4">
        <div className="flex items-center gap-2 text-[#D97706]">
          <AlertCircle className="w-5 h-5" />
          <h1 className="text-base font-semibold text-[#171717]">
            Offer Issuance Locked
          </h1>
        </div>
        <p className="text-xs text-[#525252] leading-relaxed">{eligibilityError}</p>
        <p className="text-xs text-[#737373]">
          To issue official offers, your HR seat must be approved by your Company Admin
          and your company must be verified by a Platform Admin.
        </p>
        <Link
          to="/dashboard/hr/onboarding"
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-medium rounded"
        >
          <span>View Onboarding Status</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-[#E5E5E5] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[#171717]">
              Issue Official Offer
            </h1>
            <StatusBadge
              status="verified"
              label={`${eligibleCompany.name} • Verified`}
            />
          </div>
          <p className="mt-1 text-xs text-[#737373]">
            Generate a QR-enabled official offer letter with SHA-256 integrity hash and audit log record.
          </p>
        </div>

        <Link
          to="/dashboard/hr/offers"
          className="px-3 py-1.5 text-xs font-medium border border-[#E5E5E5] hover:bg-[#FAFAFA] rounded"
        >
          View Offer Register
        </Link>
      </div>

      <IssuedOfferBanner
        issuedOffer={issuedOffer}
        duplicateWarnings={duplicateWarnings}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <IssueOfferForm
          eligibleCompany={eligibleCompany}
          onOfferReset={() => {
            setIssuedOffer(null);
            setDuplicateWarnings([]);
          }}
          onOfferIssued={(offer, dups) => {
            setIssuedOffer(offer);
            setDuplicateWarnings(dups);
          }}
        />

        <aside className="bg-[#FAFAFA] border border-[#E5E5E5] rounded p-5 space-y-4">
          <h2 className="text-xs font-semibold text-[#171717]">
            Issuance Output Pipeline
          </h2>
          <p className="text-xs text-[#737373] leading-relaxed">
            Submitting this form executes the following cryptographic and audit steps synchronously:
          </p>
          <ul className="space-y-3 text-xs text-[#525252]">
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
              <span>Assigns a unique Offer ID (`OT-YYYY-XXXXXX`).</span>
            </li>
            <li className="flex items-start gap-2.5">
              <QrCode className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
              <span>Generates a QR code linking to `/verify/:offerId`.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <FileText className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
              <span>Renders an official PDF offer letter via PDFKit.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Fingerprint className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
              <span>Computes and stores the SHA-256 document hash.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
              <span>Notifies the candidate and appends a hash-chained audit entry.</span>
            </li>
          </ul>
        </aside>
      </div>
    </div>
  );
}
