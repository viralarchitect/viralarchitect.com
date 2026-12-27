import Link from "next/link";

export default function NotFound() {
  return (
    <main className="section" id="main-content" tabIndex={-1}>
      <p className="eyebrow">VIRAL::ARCHITECT / 404</p>
      <h1>Page not found</h1>
      <div className="hero-actions">
        <Link className="primary-link" href="/">
          Return to the portfolio
        </Link>
      </div>
    </main>
  );
}
