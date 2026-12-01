import type { ReactNode } from "react";

export function ActivityItem({
  title,
  detail,
  meta,
  unread = false,
  unresolved = false,
  href,
  onClick,
  compact = false,
  urgent = false
}: {
  title: string;
  detail?: ReactNode;
  meta?: ReactNode;
  unread?: boolean;
  unresolved?: boolean;
  href?: string;
  onClick?: () => void;
  compact?: boolean;
  urgent?: boolean;
}) {
  const className = [
    "km-activity",
    unread ? "km-activity--unread" : "",
    compact ? "km-activity--compact" : "",
    urgent ? "km-activity--urgent" : ""
  ].filter(Boolean).join(" ");
  const body = compact ? (
    <>
      <span className="km-activity__main">
        <p className="km-activity__meta">
          {unread ? <span className="km-activity__dot" aria-label="Unread" /> : null}
          {detail ? <span>{detail}</span> : null}
          {unresolved ? <span className="km-sr-only">Unresolved</span> : null}
        </p>
        <p className="km-activity__title">{title}</p>
        {meta || urgent ? (
          <p className="km-activity__context">
            {urgent ? <span className="km-activity__urgent">Urgent</span> : null}
            {meta ? <span>{meta}</span> : null}
          </p>
        ) : null}
      </span>
      <span className="km-activity__go" aria-hidden="true">
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 5l5 5-5 5" />
        </svg>
      </span>
    </>
  ) : (
    <>
      <p className="km-activity__title">{title}</p>
      {detail ? <p className="km-activity__detail">{detail}</p> : null}
      <div className="km-activity__flags">
        {unread ? <span className="km-badge km-badge--info">Unread</span> : null}
        {unresolved ? <span className="km-badge km-badge--warning">Unresolved</span> : null}
        {meta ? <span className="km-activity__meta">{meta}</span> : null}
      </div>
    </>
  );
  if (href) return <a className={className} href={href}>{body}</a>;
  if (onClick) return <button type="button" className={className} onClick={onClick}>{body}</button>;
  return <article className={className}>{body}</article>;
}
