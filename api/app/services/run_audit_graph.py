from typing import Any

from ..models import Run, RunStep


def _step_kind(step: RunStep) -> str:
    if step.step_type == "context_retrieved":
        return "retrieval"
    if step.step_type == "response_generated":
        return "llm"
    if step.step_type == "tool_proposed":
        return "tool_proposal"
    if step.step_type == "approval_required":
        return "approval"
    if step.step_type == "tool_executed":
        return "mcp_tool" if step.output.get("tool_source") == "mcp" else "tool"
    if step.step_type in {"run_completed", "approval_rejected"}:
        return "terminal"
    return "system"


def _step_title(step: RunStep) -> str:
    titles = {
        "run_started": "Run Started",
        "context_retrieved": "Resource Search",
        "response_generated": "LLM Response",
        "tool_proposed": "Tool Proposed",
        "approval_required": "Approval Required",
        "tool_executed": "Tool Executed",
        "run_completed": "Run Completed",
        "approval_rejected": "Approval Rejected",
    }
    return titles.get(step.step_type, step.step_type.replace("_", " ").title())


def _step_subtitle(step: RunStep) -> str | None:
    if step.step_type == "context_retrieved":
        chunks = step.output.get("chunks", [])
        if isinstance(chunks, list):
            resource_names = sorted(
                {
                    str(chunk.get("resource_name", "Resource"))
                    for chunk in chunks
                    if isinstance(chunk, dict)
                }
            )
            if resource_names:
                return f"Retrieved {len(chunks)} chunks from {', '.join(resource_names[:3])}"
            return f"Retrieved {len(chunks)} chunks"
    if step.step_type == "response_generated":
        if step.output.get("should_call_tool"):
            return "Model decided another tool action is needed."
        return "Model produced the current answer text."
    if step.step_type == "tool_proposed":
        return str(step.output.get("tool_name", "Tool proposal"))
    if step.step_type == "approval_required":
        return str(step.output.get("tool_name", "Pending review"))
    if step.step_type == "tool_executed":
        tool_name = str(step.output.get("tool_name", "Executed tool"))
        mcp_name = step.output.get("mcp_remote_name")
        if mcp_name:
            return f"{tool_name} → {mcp_name}"
        return tool_name
    if step.step_type == "run_completed":
        return f"Run finished with status `{step.output.get('status', 'completed')}`."
    if step.step_type == "approval_rejected":
        return "A proposed tool action was rejected."
    return None


def _node_for_step(step: RunStep) -> dict[str, Any]:
    return {
        "id": f"step-{step.id}",
        "kind": _step_kind(step),
        "title": _step_title(step),
        "subtitle": _step_subtitle(step),
        "status": step.status,
        "step_index": step.step_index,
        "data": step.output,
    }


def build_run_audit_graph(run: Run, steps: list[RunStep]) -> dict[str, list[dict[str, Any]]]:
    nodes: list[dict[str, Any]] = [
        {
            "id": f"run-{run.id}-input",
            "kind": "input",
            "title": "User Input",
            "subtitle": None,
            "status": "completed",
            "step_index": 0,
            "data": {"input": run.input},
        }
    ]
    edges: list[dict[str, Any]] = []

    previous_id = nodes[0]["id"]
    for step in steps:
        node = _node_for_step(step)
        nodes.append(node)
        edges.append(
            {
                "id": f"edge-{previous_id}-{node['id']}",
                "from": previous_id,
                "to": node["id"],
                "label": None,
            }
        )
        previous_id = node["id"]

    if run.output:
        output_status = "pending" if run.status == "approval_pending" else "completed"
        output_node = {
            "id": f"run-{run.id}-output",
            "kind": "output",
            "title": "Current Output",
            "subtitle": "Latest response text returned by the model.",
            "status": output_status,
            "step_index": (steps[-1].step_index if steps else 0) + 1,
            "data": {"output": run.output, "run_status": run.status},
        }
        nodes.append(output_node)
        edges.append(
            {
                "id": f"edge-{previous_id}-{output_node['id']}",
                "from": previous_id,
                "to": output_node["id"],
                "label": None,
            }
        )

    return {"nodes": nodes, "edges": edges}
