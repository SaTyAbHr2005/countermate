import { navigate } from './router';

export function NotFound() {
  return (
    <main id="main" className="lost" tabIndex={-1}>
      <div className="lost-bill">
        <h1>This page fell off the wall.</h1>
        <p>
          The link may be old, or the handbill was torn down. Your shop is still where you left it.
        </p>
        <a
          className="btn"
          href="/app"
          onClick={(e) => {
            e.preventDefault();
            navigate('/app');
          }}
        >
          Back to the shop
        </a>
      </div>
    </main>
  );
}
