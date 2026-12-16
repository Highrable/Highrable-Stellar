interface ITrustWarningProps {
  readonly message: string;
  readonly className?: string;
}

export function TrustWarning({ message, className }: ITrustWarningProps) {
  return (
    <p
      className={`rounded-hr-md border border-warning-line bg-warning-soft px-3 py-2.5 text-body-sm text-warning-text ${className ?? ""}`.trim()}
      role="alert"
      aria-live="polite"
    >
      {message}
    </p>
  );
}
