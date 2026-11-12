import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

const NAV_LINKS = [
  { label: 'Platform', href: '/#platform' },
  { label: 'Modules', href: '/#modules' },
  { label: 'Explorer', href: '/#explorer' },
  { label: 'Insights', href: '/#insights' },
  { label: 'Architecture', href: '/#architecture' },
];

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const scrollTo = (href: string) => (e: React.MouseEvent) => {
    if (!href.startsWith('/#')) return;
    e.preventDefault();
    document.getElementById(href.slice(2))?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <motion.header
      initial={{ y: -64, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        'fixed inset-x-0 top-0 z-50 h-16 transition-all duration-300',
        scrolled
          ? 'border-b border-border-hairline bg-bg-void/70 backdrop-blur-md'
          : 'border-b border-transparent bg-bg-void/0',
      )}
    >
      <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between px-6">
        <Link to="/" className="flex items-center gap-2.5" aria-label="Ontos home">
          <img src="/logo.svg" alt="" className="size-7" />
          <span className="font-display text-[18px] font-semibold tracking-tight text-text-primary">ontos</span>
        </Link>

        <nav className="hidden items-center gap-8 md:flex" aria-label="Sections">
          {NAV_LINKS.map((l) => (
            <a
              key={l.label}
              href={l.href}
              onClick={scrollTo(l.href)}
              className="group relative text-[14px] text-text-secondary transition-colors duration-150 hover:text-text-primary"
            >
              {l.label}
              <span className="absolute -bottom-1 left-0 h-0.5 w-0 bg-iris transition-all duration-200 ease-out group-hover:w-full" />
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <span className="hidden rounded-full border border-border-hairline bg-bg-panel px-2.5 py-1 font-mono text-[11px] text-text-muted sm:inline-block">
            Read-Only Demo
          </span>
          <Link
            to="/app"
            className="group inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-iris-deep to-iris px-3.5 py-1.5 text-[14px] font-medium text-white transition-transform duration-150 hover:scale-[1.02]"
          >
            Launch Demo
            <ArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
    </motion.header>
  );
}

export default Navbar;
