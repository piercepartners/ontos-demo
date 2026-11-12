import { Link } from 'react-router';
import { StatusDot } from '@/components/ui/status-dot';
import { LICENSE_NAME, SOURCE_URL } from '@/lib/source';

const PRODUCT_LINKS = [
  { label: 'Platform', href: '/#platform' },
  { label: 'Modules', href: '/#modules' },
  { label: 'Explorer', href: '/#explorer' },
  { label: 'Insights', href: '/#insights' },
  { label: 'Architecture', href: '/#architecture' },
];

const RESOURCE_LINKS = [
  { label: 'Module Library', href: '/app/library' },
  { label: 'Ontology Studio', href: '/app/studio' },
  { label: 'Graph Explorer', href: '/app/explorer' },
  { label: 'Audit Chain', href: '/app/audit' },
];

const STATUS_PILLS = ['Graph Store', 'SHACL Validator', 'OWL-RL Reasoner', 'Audit Chain'];

export function Footer() {
  return (
    <footer className="border-t border-border-hairline bg-bg-base">
      <div className="mx-auto max-w-[1200px] px-6 py-16">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-4">
          <div>
            <div className="flex items-center gap-2.5">
              <img src="/logo.svg" alt="" className="size-6" />
              <span className="font-display text-[16px] font-semibold text-text-primary">ontos</span>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-text-muted">
              The semantic layer of the enterprise.
            </p>
          </div>

          <div>
            <h4 className="text-[11px] font-medium uppercase tracking-[0.06em] text-text-muted">Product</h4>
            <ul className="mt-3 space-y-2">
              {PRODUCT_LINKS.map((l) => (
                <li key={l.label}>
                  <a href={l.href} className="text-[13px] text-text-secondary transition-colors hover:text-text-primary">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-[11px] font-medium uppercase tracking-[0.06em] text-text-muted">Demonstration</h4>
            <ul className="mt-3 space-y-2">
              {RESOURCE_LINKS.map((l) => (
                <li key={l.label}>
                  <Link to={l.href} className="text-[13px] text-text-secondary transition-colors hover:text-text-primary">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-[11px] font-medium uppercase tracking-[0.06em] text-text-muted">System Status</h4>
            <ul className="mt-3 space-y-2">
              {STATUS_PILLS.map((s) => (
                <li key={s} className="flex items-center gap-2 text-[13px] text-text-secondary">
                  <StatusDot status="ok" />
                  {s}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-14 flex flex-col items-start justify-between gap-3 border-t border-border-hairline pt-6 sm:flex-row sm:items-center">
          <span className="text-[13px] text-text-muted">
            © 2026 Pierce Partners ·{' '}
            <a
              href={SOURCE_URL}
              target="_blank"
              rel="noreferrer"
              className="text-text-secondary underline underline-offset-2 transition-colors hover:text-text-primary"
            >
              Source code ({LICENSE_NAME})
            </a>
          </span>
          <span className="font-mono text-[11.5px] text-text-muted">
            Read-only demonstration build — fictional Acme Corp data
          </span>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
