import type { Project } from "@/types/project";

export function CardMeta({
  project,
  className = "",
}: {
  project: Project;
  className?: string;
}) {
  return (
    <div className={`mt-6 flex flex-col items-center gap-1 text-center ${className}`}>
      <h2 className="text-xl font-medium tracking-[-0.04em]">{project.name}</h2>
      <p className="text-muted text-sm">{project.category}</p>
    </div>
  );
}