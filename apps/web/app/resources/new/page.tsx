import { ResourceForm } from "@/components/resource-form";

export default function NewResourcePage() {
  return (
    <div className="page-enter">
      <div className="page-head">
        <div>
          <h1>New Resource</h1>
          <p className="muted">Paste text or upload a file for agents to retrieve.</p>
        </div>
      </div>
      <div className="anim-fade-up">
        <ResourceForm />
      </div>
    </div>
  );
}
