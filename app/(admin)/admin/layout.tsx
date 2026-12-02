import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { ThemePreferenceNotice } from "@/components/admin/theme-preference-notice";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { requireCurrentAdmin } from "@/lib/auth/current-admin";

import styles from "./layout.module.css";

const navigation = [
  { href: "/admin", label: "Resumen" },
  { href: "/admin/diagnosticos", label: "Diagnósticos" },
  { href: "/admin/analitica", label: "Analítica" },
  { href: "/admin/propuestas", label: "Propuestas" },
  { href: "/admin/proyectos", label: "Proyectos" },
  { href: "/admin/catalogo", label: "Catálogo" },
  { href: "/admin/carritos-abandonados", label: "Carritos" },
  { href: "/admin/solicitudes", label: "Solicitudes" },
  { href: "/admin/pedidos", label: "Pedidos" },
  { href: "/admin/pagos", label: "Pagos" },
  { href: "/admin/clientes", label: "Clientes" },
  { href: "/admin/sincronizacion", label: "Sincronización" },
  { href: "/admin/ajustes/sucursales", label: "Ajustes" },
  { href: "/admin/seguridad", label: "Seguridad" }
];

export const metadata: Metadata = {
  robots: { follow: false, index: false, nocache: true }
};

export default async function AdminLayout({
  children
}: Readonly<{ children: ReactNode }>) {
  const admin = await requireCurrentAdmin();

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Link href="/">JANVIER / PANEL_ADMIN</Link>
        <div className={styles.headerControls}>
          <nav
            aria-label="Navegación administrativa"
            className={styles.desktopNavigation}
          >
            {navigation.map((item) => (
              <Link href={item.href} key={item.href}>
                {item.label}
              </Link>
            ))}
            {(admin.role === "ADMIN" || admin.role === "OWNER") && (
              <Link href="/admin/operaciones">Operaciones</Link>
            )}
            <span>{admin.email}</span>
          </nav>
          <ThemeToggle />
          <details className={styles.mobileNavigation}>
            <summary>MENÚ / ADMIN</summary>
            <nav aria-label="Navegación administrativa móvil">
              {navigation.map((item) => (
                <Link href={item.href} key={item.href}>
                  {item.label}
                </Link>
              ))}
              {(admin.role === "ADMIN" || admin.role === "OWNER") && (
                <Link href="/admin/operaciones">Operaciones</Link>
              )}
              <span>{admin.email}</span>
            </nav>
          </details>
        </div>
      </header>
      <ThemePreferenceNotice />
      <main>{children}</main>
    </div>
  );
}
