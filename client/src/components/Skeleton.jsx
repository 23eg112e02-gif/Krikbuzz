export function SkeletonLine({ width = '100%', height = '14px', className = '' }) {
  return <span className={`skeleton ${className}`} style={{ width, height }} aria-hidden="true" />;
}

export function ScoreboardSkeleton() {
  return (
    <section className="card scoreboard-card" aria-label="Loading scoreboard">
      <div className="sb-top">
        <SkeletonLine width="42px" height="42px" className="skeleton-circle" />
        <div className="sb-skeleton-stack">
          <SkeletonLine width="140px" height="16px" />
          <SkeletonLine width="110px" height="28px" />
        </div>
      </div>
      <div className="sb-meta-row">
        <SkeletonLine width="72px" height="14px" />
        <SkeletonLine width="72px" height="14px" />
      </div>
    </section>
  );
}

export function FeedSkeleton() {
  return (
    <section className="card panel" aria-label="Loading commentary">
      <SkeletonLine width="130px" height="22px" />
      <div className="skeleton-list">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="skeleton-row">
            <SkeletonLine width="34px" height="28px" />
            <div className="sb-skeleton-stack">
              <SkeletonLine width="92%" height="14px" />
              <SkeletonLine width="64%" height="12px" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
