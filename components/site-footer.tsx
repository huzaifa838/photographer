import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <Link className="footer-brand" href="/">stillframe.</Link>
      <p>A home for photographs that deserve to be seen.</p>
      <nav aria-label="Legal">
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <Link href="/copyright">Copyright & reports</Link>
      </nav>
      <span className="footer-copyright">© Stillframe</span>
    </footer>
  );
}
