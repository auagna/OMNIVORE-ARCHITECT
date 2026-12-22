import { AppShell } from "@/components/layout";
import { WorkspaceAccess } from "@/features/app-state/workspace-access";
import "./member.css";

export default function MemberLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <AppShell><WorkspaceAccess>{children}</WorkspaceAccess></AppShell>
  );
}
