import { Fraunces, Figtree } from "next/font/google";
import "./globals.css";

const display = Fraunces({ subsets: ["latin"], weight: ["600", "800"], variable: "--f-display" });
const body = Figtree({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--f-body" });

export const metadata = {
  title: "Pesca del Día · Manta",
  description: "Lo que llegó hoy al puerto de Manta, en vivo.",
  icons: { icon: "/logo.svg" },
};

export const viewport = { themeColor: "#0b3b5c" };

export default function RootLayout({ children }) {
  return (
    <html lang="es" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
