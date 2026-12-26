export function MissedBanner({ summary, onDismiss }) {
  if (!summary) return null;
  return (
    <section className="missed-banner card" role="status" aria-label="What you missed">
      <div className="missed-content">
        <div className="missed-title">While you were away</div>
        <div className="missed-stats tabular">
          <span><strong>{summary.runs}</strong> runs</span>
          <span><strong>{summary.wickets}</strong> wkt{summary.wickets === 1 ? '' : 's'}</span>
          <span><strong>{summary.boundaries}</strong> boundar{summary.boundaries === 1 ? 'y' : 'ies'} ({summary.fours}×4, {summary.sixes}×6)</span>
          <span className="muted small">({summary.count} balls)</span>
        </div>
      </div>
      <button type="button" className="btn missed-dismiss" onClick={onDismiss} aria-label="Dismiss recap">
        Got it
      </button>
    </section>
  );
}
