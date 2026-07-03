type StepId = "prepare" | "tour" | "official" | "enrich" | "generate" | "done";

type Step = {
  id: StepId;
  label: string;
  skip?: boolean;
};

type Props = {
  eventName: string;
  statusText: string;
  steps: Step[];
  currentStep: StepId;
};

function stepState(
  stepId: StepId,
  current: StepId,
  order: StepId[]
): "done" | "active" | "pending" {
  const ci = order.indexOf(current);
  const si = order.indexOf(stepId);
  if (si < ci || current === "done") return "done";
  if (si === ci) return "active";
  return "pending";
}

export default function DraftGeneratingLoader({
  eventName,
  statusText,
  steps,
  currentStep,
}: Props) {
  const order = steps.map((s) => s.id);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-stone-200 bg-white p-8 shadow-sm dark:border-stone-700 dark:bg-stone-900">
      <div className="draft-loader-glow pointer-events-none absolute inset-0" />

      <p className="relative mb-1 text-sm font-medium text-amber-600 dark:text-amber-400">
        AI 초안 작성
      </p>
      <h1 className="relative mb-8 text-xl font-bold text-stone-900 dark:text-stone-100">
        {eventName}
      </h1>

      <div className="relative flex flex-col items-center py-4 text-center">
        <div className="draft-loader-orbit mb-8">
          <div className="draft-loader-ring draft-loader-ring-1" />
          <div className="draft-loader-ring draft-loader-ring-2" />
          <div className="draft-loader-core">
            <span className="text-lg">✨</span>
          </div>
        </div>

        <p className="draft-loader-shimmer text-sm font-medium text-stone-700 dark:text-stone-200">
          {statusText}
        </p>
        <p className="mt-2 text-xs text-stone-400">
          보통 1~2분 정도 걸려요
        </p>

        <ul className="mt-10 w-full max-w-xs space-y-3 text-left">
          {steps.map((step) => {
            const state = stepState(step.id, currentStep, order);
            return (
              <li
                key={step.id}
                className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-all duration-500 ${
                  state === "active"
                    ? "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
                    : state === "done"
                      ? "text-stone-500 dark:text-stone-400"
                      : "text-stone-400 dark:text-stone-600"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    state === "active"
                      ? "bg-amber-500 text-stone-950 draft-loader-pulse"
                      : state === "done"
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : "bg-stone-100 text-stone-400 dark:bg-stone-800"
                  }`}
                >
                  {state === "done" ? "✓" : state === "active" ? "→" : "○"}
                </span>
                <span className={state === "active" ? "font-medium" : ""}>
                  {step.label}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
