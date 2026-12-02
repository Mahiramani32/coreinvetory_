// Shared layout for the sign in and register pages.
// The left panel doubles as a legend for the stock bar colors used across the app.
export default function AuthShell({ children }) {
  return (
    <div className="auth">
      <section className="auth-side">
        <div className="brand" style={{ padding: 0 }}>
          <img src="/favicon.svg" width="30" height="30" alt="" />
          CoreInventory
        </div>

        <h2 className="auth-statement">Know what is on the shelf.</h2>

        <div className="auth-shelf" aria-label="How stock bars read">
          <div className="auth-shelf-row">
            <div>
              <span>Healthy stock</span>
              <span>above minimum</span>
            </div>
            <div className="gauge" style={{ "--fill": 0.9 }}>
              <span />
            </div>
          </div>
          <div className="auth-shelf-row">
            <div>
              <span>Running low</span>
              <span>at or under minimum</span>
            </div>
            <div className="gauge low" style={{ "--fill": 0.4 }}>
              <span />
            </div>
          </div>
          <div className="auth-shelf-row">
            <div>
              <span>Sold out</span>
              <span>reorder now</span>
            </div>
            <div className="gauge out" style={{ "--fill": 0 }}>
              <span />
            </div>
          </div>
        </div>
      </section>

      <section className="auth-main">{children}</section>
    </div>
  );
}
