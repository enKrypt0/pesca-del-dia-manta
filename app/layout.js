import "./globals.css";

export const metadata = {
  title: "Pesca del Día · Manta",
  description: "Lo que llegó hoy al puerto de Manta, en vivo.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
