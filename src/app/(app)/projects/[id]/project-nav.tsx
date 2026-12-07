"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function ProjectNav({ projectId }: { projectId: string }) {
  const pathname = usePathname();

  // In the order a project moves: plan money, do the work, handle changes, report, paperwork
  const navItems = [
    { name: "Overview", href: `/projects/${projectId}` },
    { name: "Milestones & billing", href: `/projects/${projectId}/milestones` },
    { name: "Tasks", href: `/projects/${projectId}/board` },
    { name: "Change requests", href: `/projects/${projectId}/changes` },
    { name: "Client updates", href: `/projects/${projectId}/updates` },
    { name: "Proposal & contract", href: `/projects/${projectId}/deal-room` },
  ];

  return (
    <div className="overflow-x-auto pb-1 pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <nav className="flex gap-2 min-w-max" aria-label="Project sections">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                "pressable whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[13.5px] font-bold",
                isActive
                  ? "bg-ink text-sun"
                  : "bg-card hover:bg-sun-soft"
              )}
            >
              {item.name}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
