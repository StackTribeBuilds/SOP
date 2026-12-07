import Link from "next/link";
import { ArrowLeft, Settings } from "lucide-react";
import { getProjectById, getProjectGates } from "@/lib/project-actions";
import { ProjectStatusControl } from "./project-status-control";
import { EmailButton } from "@/components/email/email-button";
import { notFound } from "next/navigation";
import { ProjectNav } from "./project-nav";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default async function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = await params;
  const projectId = resolvedParams.id;
  
  const [project, gates] = await Promise.all([getProjectById(projectId), getProjectGates(projectId)]);
  if (!project || !gates) notFound();

  return (
    <div className="space-y-6">
      <div className="space-y-5">
        {/* Same black hero as every page header, with the project's status controls inside it */}
        <div className="rounded-2xl border-2 border-ink bg-ink px-5 py-5 text-white shadow-[var(--shadow-surface)] sm:px-7 sm:py-6">
          <Link href="/projects" className="mb-3 flex w-fit items-center gap-1 text-[13px] font-semibold text-white/70 hover:text-sun">
            <ArrowLeft className="h-3.5 w-3.5" />
            Projects
          </Link>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="display text-[34px] sm:text-[42px] text-sun">{project.name}</h1>
                {project.isRecurring && <Badge variant="success">Recurring</Badge>}
              </div>
              <p className="mt-1 text-sm text-white/75">
                <Link href={`/clients/${project.clientId}/onboard`} className="font-semibold text-white hover:text-sun">{project.client?.company}</Link>
                {project.projectOwner && <> · Owner {project.projectOwner.name}</>}
                {project.techOwner && project.techOwner.id !== project.projectOwner?.id && <> · Tech {project.techOwner.name}</>}
              </p>
              <div className="mt-4">
                <ProjectStatusControl projectId={projectId} gates={gates} />
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <EmailButton context={{ projectId }} label="Email client" />
              <Button variant="outline" size="sm" asChild>
                <Link href={`/projects/${projectId}/settings`}>
                  <Settings className="h-4 w-4" />
                  Edit details
                </Link>
              </Button>
            </div>
          </div>
        </div>

        <ProjectNav projectId={projectId} />
      </div>

      <div>{children}</div>
    </div>
  );
}
