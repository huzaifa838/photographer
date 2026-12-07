"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "firebase/auth";
import { Aperture, ArrowUpRight, Menu, Search, X } from "lucide-react";
import { Suspense, useState } from "react";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { useAuth } from "@/components/auth-provider";
import { ThemeSelector } from "@/components/theme-selector";

const links = [
  { href: "/explore", label: "Explore Photos" },
  { href: "/categories", label: "Categories" },
];

function DesktopNavigation() {
  const pathname = usePathname();

  return (
    <nav className="desktop-nav" aria-label="Main navigation">
      {links.map((link) => (
        <Link
          aria-current={pathname === link.href ? "page" : undefined}
          className="nav-link"
          href={link.href}
          key={link.href}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

export function SiteHeader() {
  const { user, isAdmin } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleSignOut() {
    await signOut(getFirebaseAuth());
    setMenuOpen(false);
  }

  return (
    <header className="site-header">
      <div className="header-inner">
        <Link className="brand" href="/" aria-label="Stillframe home">
          <span className="brand-mark"><Aperture size={19} strokeWidth={1.8} /></span>
          <span>stillframe<span className="brand-period">.</span></span>
        </Link>

        <Suspense
          fallback={
            <nav className="desktop-nav" aria-label="Main navigation">
              {links.map((link) => (
                <Link className="nav-link" href={link.href} key={link.href}>
                  {link.label}
                </Link>
              ))}
            </nav>
          }
        >
          <DesktopNavigation />
        </Suspense>

        <div className="header-actions">
          <ThemeSelector />
          <Link className="icon-link search-link" href="/search" aria-label="Search photographs">
            <Search size={18} />
          </Link>
          <Link className="button button-small header-upload" href="/upload">Upload Photo</Link>
          {user ? (
            <>
              <Link className="header-dashboard" href="/dashboard">My Photos</Link>
              {isAdmin && <Link className="header-dashboard" href="/admin">Admin</Link>}
              <Link className="header-profile" href="/settings">Profile</Link>
              <button className="header-logout" onClick={handleSignOut} type="button">Log out</button>
            </>
          ) : (
            <>
              <Link className="header-login" href="/login">Log in</Link>
              <Link className="button button-small header-register" href="/register">
                Register <ArrowUpRight size={15} />
              </Link>
            </>
          )}
          <button
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            className="mobile-menu-button"
            onClick={() => setMenuOpen((open) => !open)}
            type="button"
          >
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav className="mobile-nav" aria-label="Mobile navigation">
          <Link href="/" onClick={() => setMenuOpen(false)}>Home</Link>
          {links.map((link) => <Link href={link.href} key={link.href} onClick={() => setMenuOpen(false)}>{link.label}</Link>)}
          <Link href="/search" onClick={() => setMenuOpen(false)}>Search</Link>
          <ThemeSelector compact />
          <Link href="/upload" onClick={() => setMenuOpen(false)}>Upload Photo</Link>
          {user ? (
            <>
              <Link href="/dashboard" onClick={() => setMenuOpen(false)}>My Photos</Link>
              {isAdmin && <Link href="/admin" onClick={() => setMenuOpen(false)}>Admin</Link>}
              <Link href="/settings" onClick={() => setMenuOpen(false)}>Profile</Link>
              <button onClick={handleSignOut} type="button">Log out</button>
            </>
          ) : (
            <>
              <Link href="/login" onClick={() => setMenuOpen(false)}>Log in</Link>
              <Link href="/register" onClick={() => setMenuOpen(false)}>Register</Link>
            </>
          )}
        </nav>
      )}
    </header>
  );
}
