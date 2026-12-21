import { DashboardLayout } from "@/components/layout/DashboardLayout"
import { LanguageProvider } from "@/context/LanguageContext"

export default function AppDashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <LanguageProvider>
      <DashboardLayout>{children}</DashboardLayout>
    </LanguageProvider>
  )
}
