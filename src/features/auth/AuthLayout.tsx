import type { ReactNode } from 'react';
import { BrandMark } from '@/components/layout/BrandMark';
import styles from './AuthLayout.module.css';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div className={styles.heroInner}>
          <BrandMark inverse subtitle="Lash Ramush Investment" />
          <h1 className={styles.heroTitle}>{title}</h1>
          <p className={styles.heroText}>{subtitle}</p>
        </div>
      </header>
      <main className={styles.body}>
        {children}
        <p className={styles.footer}>LRI Fleet prototype · Demo environment · Not for operational use</p>
      </main>
    </div>
  );
}
