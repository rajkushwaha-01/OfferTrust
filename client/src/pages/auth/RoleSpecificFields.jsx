/**
 * Contextual registration fields for candidate, HR, and company_admin roles.
 *
 * @param {Object} props
 * @param {string} props.role - Selected registration role.
 * @param {Object} props.fields - Field state values.
 * @param {Object} props.setters - Field state setters.
 */
export default function RoleSpecificFields({ role, fields, setters }) {
  if (role === 'candidate') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="register-college" className="block text-xs font-medium text-[#171717] mb-1.5">
            College / University
          </label>
          <input
            id="register-college"
            type="text"
            value={fields.collegeName}
            onChange={(e) => setters.setCollegeName(e.target.value)}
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
            value={fields.branch}
            onChange={(e) => setters.setBranch(e.target.value)}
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
            value={fields.rollNumber}
            onChange={(e) => setters.setRollNumber(e.target.value)}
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
            value={fields.graduationYear}
            onChange={(e) => setters.setGraduationYear(e.target.value)}
            placeholder="2026"
            className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
          />
        </div>
      </div>
    );
  }

  if (role === 'hr' || role === 'company_admin') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="register-company" className="block text-xs font-medium text-[#171717] mb-1.5">
            Company Name
          </label>
          <input
            id="register-company"
            type="text"
            value={fields.requestedCompanyName}
            onChange={(e) => setters.setRequestedCompanyName(e.target.value)}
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
            value={fields.designation}
            onChange={(e) => setters.setDesignation(e.target.value)}
            placeholder={role === 'hr' ? 'Talent Acquisition Lead' : 'VP People'}
            className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
          />
        </div>
      </div>
    );
  }

  return null;
}
