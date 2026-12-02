import type { ReactNode } from "react";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { PageHero } from "@/components/marketing/page-hero";
import styles from "./laboratory.module.css";

export function LabPage({
  title,
  description,
  children
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <>
      <SiteHeader />
      <main>
        <PageHero
          title={title}
          description={description}
          label="JANVIER / LABORATORIO"
          titleSize="medium"
        />
        <div className={styles.content}>{children}</div>
      </main>
      <SiteFooter />
    </>
  );
}
