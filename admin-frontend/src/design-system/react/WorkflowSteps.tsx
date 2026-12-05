export type WorkflowState = "complete" | "current" | "upcoming" | "blocked";
export function WorkflowSteps({
  label = "Progress",
  steps,
}: {
  label?: string;
  steps: Array<{
    id: string;
    label: string;
    state: WorkflowState;
    detail?: string;
  }>;
}) {
  return (
    <ol className="km-connected-steps" aria-label={label}>
      {steps.map((step, index) => (
        <li
          key={step.id}
          data-state={step.state}
          aria-current={step.state === "current" ? "step" : undefined}
        >
          <span className="km-connected-steps__dot" aria-hidden="true">
            {step.state === "complete"
              ? "✓"
              : step.state === "blocked"
                ? "!"
                : index + 1}
          </span>
          <span>
            <strong>{step.label}</strong>
            <small>
              {step.state === "complete"
                ? "Completed"
                : step.state === "current"
                  ? "Current"
                  : step.state === "blocked"
                    ? "Blocked"
                    : "Upcoming"}
            </small>
            {step.detail ? <small>{step.detail}</small> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}
