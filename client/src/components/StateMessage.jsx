export function StateMessage({ title, detail, action, tone = 'info' }) {
  return (
    <section className={`state-banner state-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <div className="state-banner-body">
        <strong>{title}</strong>
        {detail && <span>{detail}</span>}
      </div>
      {action && <div className="state-banner-action">{action}</div>}
    </section>
  );
}
