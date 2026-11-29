import { ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function BrandMark({ to = '/' }) {
  return (
    <Link to={to} aria-label="OfferTrust Home" className="inline-flex items-center gap-2.5 group focus:outline-none focus:ring-1 focus:ring-[#F97316] rounded">
      <span className="w-6 h-6 rounded bg-[#171717] text-white flex items-center justify-center shrink-0">
        <ShieldCheck className="w-3.5 h-3.5 text-[#F97316]" strokeWidth={2.25} />
      </span>
      <span className="font-semibold tracking-tight text-sm text-[#171717]">
        OfferTrust
      </span>
    </Link>
  );
}
