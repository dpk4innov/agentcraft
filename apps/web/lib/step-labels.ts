export const STEP_LABELS: Record<string, string> = {
  run_started: "Run Started",
  context_retrieved: "Retrieved Context",
  response_generated: "Generated Response",
  tool_proposed: "Tool Proposed",
  approval_required: "Approval Required",
  tool_executed: "Tool Executed",
  run_completed: "Run Completed",
  approval_rejected: "Approval Rejected",
};

export function stepLabel(stepType: string): string {
  return STEP_LABELS[stepType] ?? stepType.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
