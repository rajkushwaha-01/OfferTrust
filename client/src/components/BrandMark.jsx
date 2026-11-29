import { ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function BrandMark({ to = '/', showTag = false }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 group focus:outline-none">
      <span className="w-6 h-6 rounded bg-[#171717] text-white flex items-center justify-center shrink-0">
        <ShieldCheck className="w-3.5 h-3.5 text-[#F97316]" strokeWidth={2.25} />
      </span>
      <span className="font-semibold tracking-tight text-sm text-[#171717]">
        OfferTrust
      </span>
      {showTag && (
        <span className="text-[10px] font-mono uppercase tracking-wider text-[#737373] bg-[#FAFAFA] border border-[#E5E5E5] px-1.5 py-0.5 rounded-[2px]">
          Verify
        </span>
      )}
    </Link>
  );
}
