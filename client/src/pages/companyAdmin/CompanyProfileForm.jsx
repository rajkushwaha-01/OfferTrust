import { AlertCircle, CheckCircle2, Upload } from 'lucide-react';

const INDUSTRIES = [
  'Enterprise Software',
  'Financial Technology',
  'Healthcare & Biotech',
  'E-Commerce & Retail',
  'Cloud Infrastructure',
  'Consulting & Services',
  'Other',
];

/**
 * Company registration and profile update form for Company Admins.
 *
 * @param {Object} props
 */
export default function CompanyProfileForm({
  company,
  fields,
  setters,
  docFile,
  setDocFile,
  savingCompany,
  companyMsg,
  companyErr,
  onSubmit,
}) {
  return (
    <section className="bg-white border border-[#E5E5E5] rounded">
      <div className="px-6 py-4 border-b border-[#E5E5E5] flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[#171717]">
            Company Registration &amp; Profile
          </h2>
          <p className="text-xs text-[#737373] mt-0.5">
            Only platform-verified companies can authorize HR users to issue official offers.
          </p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="p-6 space-y-5">
        {companyMsg && (
          <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded flex items-center gap-2 text-xs text-[#16A34A]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{companyMsg}</span>
          </div>
        )}
        {companyErr && (
          <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded flex items-center gap-2 text-xs text-[#DC2626]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{companyErr}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#171717] mb-1.5">
              Legal Company Name
            </label>
            <input
              type="text"
              required
              value={fields.name}
              onChange={(e) => setters.setName(e.target.value)}
              placeholder="Legal company name"
              className="w-full h-9 px-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#171717] mb-1.5">
              Official Domain (no free providers)
            </label>
            <input
              type="text"
              required
              value={fields.officialDomain}
              onChange={(e) => setters.setOfficialDomain(e.target.value)}
              placeholder="acme.com"
              className="w-full h-9 px-3 text-xs font-mono border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#171717] mb-1.5">
              Website URL
            </label>
            <input
              type="url"
              value={fields.website}
              onChange={(e) => setters.setWebsite(e.target.value)}
              placeholder="https://acme.com"
              className="w-full h-9 px-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#171717] mb-1.5">Industry</label>
            <select
              value={fields.industry}
              onChange={(e) => setters.setIndustry(e.target.value)}
              className="w-full h-9 px-3 text-xs bg-white border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
            >
              {INDUSTRIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#171717] mb-1.5">
              Headquarters Location
            </label>
            <input
              type="text"
              value={fields.headquarters}
              onChange={(e) => setters.setHeadquarters(e.target.value)}
              placeholder="Bengaluru, India"
              className="w-full h-9 px-3 text-xs border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#171717] mb-1.5">
              Registration / CIN / Tax ID
            </label>
            <input
              type="text"
              value={fields.registrationNumber}
              onChange={(e) => setters.setRegistrationNumber(e.target.value)}
              placeholder="CIN-U72900KA2021PTC104829"
              className="w-full h-9 px-3 text-xs font-mono border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#171717] mb-1.5">
            Verification Document (PDF, PNG, JPG — max 10MB)
          </label>
          <label className="flex flex-col items-center justify-center gap-1.5 px-6 py-5 border border-dashed border-[#E5E5E5] rounded bg-[#FAFAFA] hover:bg-[#F4F4F5] cursor-pointer transition-colors">
            <Upload className="w-5 h-5 text-[#737373]" />
            <span className="text-xs font-medium text-[#171717]">
              {docFile
                ? docFile.name
                : company?.verificationDocument?.originalName
                ? `Replace current document (${company.verificationDocument.originalName})`
                : 'Select incorporation certificate or registration proof'}
            </span>
            <span className="text-[11px] text-[#737373]">
              Stored securely with SHA-256 hash; never publicly exposed
            </span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(e) => setDocFile(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingCompany}
            className="px-4 py-2 bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs font-medium rounded transition-colors"
          >
            {savingCompany ? 'Saving...' : 'Save & Submit for Verification'}
          </button>
        </div>
      </form>
    </section>
  );
}
