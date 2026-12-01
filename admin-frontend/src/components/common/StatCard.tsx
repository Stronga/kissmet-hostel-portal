export function StatCard({ label, value, helper, tone = "default" }: { label: string; value: string | number; helper?: string; tone?: "default" | "success" | "warning" | "danger" }) {
  return (
    <section className={`km-stat km-stat--${tone}`}>
      <p className="km-stat__label">{label}</p>
      <p className="km-stat__value">{value}</p>
      {helper ? <p className="km-stat__helper">{helper}</p> : null}
    </section>
  );
}
