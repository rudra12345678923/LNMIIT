import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { AppShell } from "@/components/app-shell";
import { loadKnowledge } from "@/server/knowledge";

// The knowledge graph changes whenever a CIF is shared, so render on request.
export const dynamic = "force-dynamic";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "LNMIIT",
  description: "Course information for LNMIIT students and faculty.",
};

const themeScript = `try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const knowledge = await loadKnowledge();
  // Concept bodies are only needed by the graph explorer, which fetches them.
  const slim = { ...knowledge, graph: { ...knowledge.graph, nodes: knowledge.graph.nodes.map((n) => ({ ...n, body: "" })) } };
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${geist.variable} ${geistMono.variable} font-sans`}>
        <Providers knowledge={slim}>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
