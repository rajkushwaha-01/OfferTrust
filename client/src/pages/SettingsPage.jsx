import { useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../services/api';
import { ROLE_LABELS } from '../utils/roles';

function RoleProfileFields({ role, fields, setters }) {
  if (role === 'hr' || role === 'company_admin') {
    return (
      <div>
        <label className="block text-xs font-medium text-[#171717] mb-1.5">Designation</label>
        <input
          type="text"
          value={fields.designation}
          onChange={(e) => setters.setDesignation(e.target.value)}
          className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
        />
      </div>
    );
  }
  if (role !== 'candidate' && role !== 'placement_coordinator') return null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div>
        <label className="block text-xs font-medium text-[#171717] mb-1.5">
          College / Institution
        </label>
        <input
          type="text"
          value={fields.collegeName}
          onChange={(e) => setters.setCollegeName(e.target.value)}
          className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
        />
      </div>
      {role === 'candidate' ? (
        <>
          <div>
            <label className="block text-xs font-medium text-[#171717] mb-1.5">Branch</label>
            <input
              type="text"
              value={fields.branch}
              onChange={(e) => setters.setBranch(e.target.value)}
              className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#171717] mb-1.5">Roll Number</label>
            <input
              type="text"
              value={fields.rollNumber}
              onChange={(e) => setters.setRollNumber(e.target.value)}
              className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#171717] mb-1.5">
              Graduation Year
            </label>
            <input
              type="number"
              value={fields.graduationYear}
              onChange={(e) => setters.setGraduationYear(e.target.value)}
              className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
            />
          </div>
        </>
      ) : (
        <div>
          <label className="block text-xs font-medium text-[#171717] mb-1.5">Department</label>
          <input
            type="text"
            value={fields.department}
            onChange={(e) => setters.setDepartment(e.target.value)}
            className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
          />
        </div>
      )}
    </div>
  );
}

export default function SettingsPage() {
  const { user, updateUserProfile } = useAuth();
  const profile = user?.profile || {};
  const [name, setName] = useState(user?.name || '');
  const [collegeName, setCollegeName] = useState(profile.collegeName || '');
  const [branch, setBranch] = useState(profile.branch || '');
  const [rollNumber, setRollNumber] = useState(profile.rollNumber || '');
  const [graduationYear, setGraduationYear] = useState(profile.graduationYear || '');
  const [department, setDepartment] = useState(profile.department || '');
  const [designation, setDesignation] = useState(profile.designation || '');

  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSuccess('');
    setError('');
    setSaving(true);

    try {
      await updateUserProfile({
        name,
        collegeName,
        branch,
        rollNumber,
        graduationYear: graduationYear ? Number(graduationYear) : null,
        department,
        designation,
      });
      setSuccess('Profile settings saved.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update profile'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div className="pb-4 border-b border-[#E5E5E5]">
        <h1 className="text-xl font-semibold text-[#171717]">Profile &amp; Settings</h1>
        <p className="mt-1 text-xs text-[#737373]">
          Manage your OfferTrust profile details for {ROLE_LABELS[user?.role] || 'your account'}.
        </p>
      </div>

      {success && (
        <div className="p-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded flex items-center gap-2 text-xs text-[#16A34A]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded flex items-center gap-2 text-xs text-[#DC2626]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="p-6 bg-white border border-[#E5E5E5] rounded space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#171717] mb-1.5">
              Full Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-9 px-3 bg-white text-[13px] border border-[#E5E5E5] rounded outline-none focus:border-[#F97316]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#171717] mb-1.5">
              Email (read-only)
            </label>
            <input
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full h-9 px-3 bg-[#FAFAFA] text-[13px] text-[#737373] border border-[#E5E5E5] rounded"
            />
          </div>
        </div>

        <RoleProfileFields
          role={user?.role}
          fields={{ collegeName, branch, rollNumber, graduationYear, department, designation }}
          setters={{
            setCollegeName,
            setBranch,
            setRollNumber,
            setGraduationYear,
            setDepartment,
            setDesignation,
          }}
        />

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs font-medium rounded transition-colors"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
