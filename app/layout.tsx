import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "REMOTE RACK INSPECTION",
  description: "Gestión técnica de inspecciones remotas y presenciales de sistemas de almacenaje.",
  applicationName: "REMOTE RACK INSPECTION"
};
export const viewport: Viewport = { themeColor: "#101b32", width: "device-width", initialScale: 1 };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es"><body>{children}</body></html>;
}