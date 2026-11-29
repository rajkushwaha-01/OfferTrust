const STATUS_STYLES = {
  verified: {
    label: 'Verified',
    classes: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
    dot: 'bg-[#16A34A]',
  },
  genuine: {
    label: 'Genuine',
    classes: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
    dot: 'bg-[#16A34A]',
  },
  approved: {
    label: 'Approved',
    classes: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
    dot: 'bg-[#16A34A]',
  },
  pending: {
    label: 'Pending',
    classes: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
    dot: 'bg-[#D97706]',
  },
  rejected: {
    label: 'Rejected',
    classes: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
    dot: 'bg-[#DC2626]',
  },
  expired: {
    label: 'Expired',
    classes: 'bg-[#F9FAFB] text-[#4B5563] border-[#E5E7EB]',
    dot: 'bg-[#6B7280]',
  },
};

/**
 * Renders a semantic status pill with color-coded indicator dot.
 *
 * @param {Object} props
 * @param {string} [props.status='pending'] - Status key (`verified`, `genuine`, `approved`, `pending`, `rejected`, `expired`).
 * @param {string} [props.label] - Optional custom label override.
 */
export default function StatusBadge({ status = 'pending', label }) {
  const key = String(status).toLowerCase();
  const style = STATUS_STYLES[key] || STATUS_STYLES.pending;

  return (
    <span
      role="status"
      aria-label={`Status: ${label || style.label}`}
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium rounded border ${style.classes}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      <span>{label || style.label}</span>
    </span>
  );
}
