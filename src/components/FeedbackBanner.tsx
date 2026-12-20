import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

interface FeedbackBannerProps {
  variant: 'success' | 'error' | 'info';
  message: string;
  onDismiss?: () => void;
}

export function FeedbackBanner({ variant, message, onDismiss }: FeedbackBannerProps) {
  const styles =
    variant === 'success'
      ? 'bg-success-container text-on-success-container border-success/20'
      : variant === 'error'
      ? 'bg-error-container text-on-error-container border-error/20'
      : 'bg-primary-container text-on-primary-container border-primary/20';

  const Icon =
    variant === 'success' ? CheckCircle2 : variant === 'error' ? AlertCircle : Info;

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`rounded-md border px-gutter-md py-gutter-sm flex items-start gap-gutter-sm ${styles}`}
    >
      <Icon size={18} className="shrink-0 mt-0.5" aria-hidden="true" />
      <p className="font-body text-body-sm flex-1">{message}</p>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="shrink-0 p-0.5 rounded hover:bg-black/5 transition-colors"
        >
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
