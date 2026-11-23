import type { Metadata } from "next";
import { Rubik } from "next/font/google";
import "./globals.css";

import DocumentPreviewHost from "@/components/ui/document-preview";

const rubik = Rubik({
  variable: "--font-rubik",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Mujahid Azzam",
  description: "Multidisciplinary designer & developer.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${rubik.variable} h-full antialiased`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){window.__jaidEntry=location.pathname;try{var p=localStorage.getItem("theme")||"dark";var d=p!=="light";document.documentElement.setAttribute("data-theme",d?"dark":"light")}catch(e){document.documentElement.setAttribute("data-theme","dark")}})()`,
          }}
        />
      </head>
      <body className="flex min-h-full flex-col">
        {children}
        <DocumentPreviewHost />
      </body>
    </html>
  );
}
