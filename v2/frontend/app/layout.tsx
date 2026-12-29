import type { Metadata } from "next"
import "./globals.css"
import { Sidebar } from "@/components/layout/sidebar"
import { Topbar } from "@/components/layout/topbar"

export const metadata: Metadata = {
  title: "SENTINELX 2.0 — Financial Crime Intelligence",
  description: "Graph-based financial crime investigation platform",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full bg-[#020617] text-slate-200">
        <div className="flex flex-col h-full">
          <Topbar />
          <div className="flex-1 relative pl-[4rem]">
            <Sidebar />
            <main className="inset-0 absolute flex flex-col h-full overflow-y-auto p-6 lg:p-8">
              {children}
            </main>
          </div>
        </div>
      </body>
    </html>
  )
}
