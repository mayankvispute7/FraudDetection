import type { Metadata } from "next"
import "./globals.css"
import { Sidebar } from "@/components/layout/sidebar"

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
    <html lang="en">
      <body>
        <div className="min-h-screen lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
          <Sidebar />
          <main id="main-content" className="mx-auto w-full min-w-0 max-w-[90rem] px-4 py-7 sm:px-7 lg:px-10 lg:py-10">
            {children}
          </main>
        </div>
      </body>
    </html>
  )
}
