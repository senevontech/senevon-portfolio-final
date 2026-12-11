import Link from "next/link";

export default function NotFound() {
  return (
    <section className="hero">
      <div className="container">
        <p className="eyebrow">404</p>
        <h1>This page doesn’t exist.</h1>
        <p className="lead">The link may be broken, or the page may have moved.</p>
        <div className="actions">
          <Link href="/">Back to home</Link>
        </div>
      </div>
    </section>
  );
}
