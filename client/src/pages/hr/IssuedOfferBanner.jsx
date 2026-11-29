import { Link } from 'react-router-dom';
import { CheckCircle2, Download, ExternalLink } from 'lucide-react';
import DuplicateWarningsPanel from '../../components/DuplicateWarningsPanel';
import { getOfferPdfUrl } from '../../services/offerService';

export default function IssuedOfferBanner({ issuedOffer, duplicateWarnings }) {
  if (!issuedOffer) return null;

  return (
    <div className="p-5 bg-[#F0FDF4] border border-[#BBF7D0] rounded space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#16A34A]">
          <CheckCircle2 className="w-4 h-4" />
          <span>Offer Issued: {issuedOffer.offerId}</span>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={getOfferPdfUrl(issuedOffer.offerId)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#171717] hover:bg-[#262626] text-white text-xs font-medium rounded"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Offer PDF</span>
          </a>
          <Link
            to={`/verify/${issuedOffer.offerId}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#E5E5E5] hover:bg-[#FAFAFA] text-xs font-medium text-[#171717] rounded"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Public Verify</span>
          </Link>
        </div>
      </div>
      <div className="text-xs font-mono text-[#171717] break-all">
        SHA-256: {issuedOffer.document?.sha256Hash}
      </div>
      {duplicateWarnings.length > 0 && (
        <div className="pt-2">
          <DuplicateWarningsPanel duplicates={duplicateWarnings} />
        </div>
      )}
    </div>
  );
}
