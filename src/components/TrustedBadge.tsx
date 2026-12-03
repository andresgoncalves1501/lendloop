const TrustedBadge = () => {
  return (
    <span
      title="Verified by a LendLoop admin"
      className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800"
    >
      <span aria-hidden>★</span> Trusted lender
    </span>
  );
};

export default TrustedBadge;
