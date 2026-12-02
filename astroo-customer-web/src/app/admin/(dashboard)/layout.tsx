import { DashboardLayout } from "@/modules/admin/components/layout/DashboardLayout"

export default function AppDashboardLayout({ children }: { children: React.ReactNode }) {
  return <DashboardLayout>{children}</DashboardLayout>
}
