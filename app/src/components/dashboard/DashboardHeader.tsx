import { Link } from 'react-router';
import { motion } from 'framer-motion';
import { Lock, ShieldCheck } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Dashboard §1 — time-aware greeting, workspace meta (real snapshot/module
 * counts from trpc.dashboard.overview) and read-only audit verification link.
 */
export function DashboardHeader() {
  const { user } = useAuth();
  const overview = trpc.dashboard.overview.useQuery();
  const auditVerify = trpc.audit.verify.useQuery();

  const firstName = user?.name?.split(' ')[0] ?? 'Amara';
  const ws = overview.data?.workspace;
  const kpis = overview.data?.kpis;
  const chainOk = auditVerify.data?.intact ?? true;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: EASE }}
      className="flex flex-wrap items-end justify-between gap-4"
    >
      <div>
        <h1 className="font-display text-[32px] font-semibold leading-[1.2] tracking-[-0.02em] text-text-primary">
          {greeting()}, {firstName}
        </h1>
        <p className="mt-1 text-[13px] text-text-secondary">
          Workspace{' '}
          <span className="font-medium text-text-primary">{ws?.name ?? '…'}</span>
          {' · '}
          {kpis ? `${kpis.modulesActive} modules active` : '…'}
          {' · graph snapshot '}
          <span className="font-mono text-text-accent">{kpis?.snapshot?.label ?? '…'}</span>
        </p>
      </div>
      <div className="flex items-center gap-2.5">
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-border-hairline bg-bg-panel px-3 py-2 font-mono text-[12px] text-text-secondary">
          <Lock className="size-3.5 text-iris-bright" />
          Read-Only Demo
        </span>
        <Link
          to="/app/audit"
          className="inline-flex items-center gap-2 rounded-lg border border-border-hairline bg-bg-panel px-3.5 py-2 text-[13px] text-text-secondary transition-colors duration-150 hover:border-border-glow hover:text-text-primary"
        >
          <ShieldCheck className={chainOk ? 'size-4 text-ok' : 'size-4 text-risk'} />
          {auditVerify.data ? `Audit Chain: ${auditVerify.data.totalRows} verified` : 'Verify Audit Chain'}
        </Link>
      </div>
    </motion.div>
  );
}
