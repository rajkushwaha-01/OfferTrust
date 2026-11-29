/**
 * Keyboard-accessible skip link targeting `#main-content`.
 */
export default function SkipLink() {
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:border focus:border-[#E5E5E5] focus:bg-white focus:px-3 focus:py-2 focus:text-xs focus:text-[#171717] focus:ring-2 focus:ring-[#C2410C]"
    >
      Skip to main content
    </a>
  );
}
