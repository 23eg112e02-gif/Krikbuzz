import { StateMessage } from './StateMessage.jsx';
import { FeedSkeleton } from './Skeleton.jsx';

export function Feed({ balls, status }) {
  if (!balls.length && status === 'loading') return <FeedSkeleton />;
  if (!balls.length) return <StateMessage title="No balls yet" detail="Waiting for the live feed." />;
  return (
    <section className="card panel" aria-labelledby="feed-heading">
      <div className="panel-head">
        <h1 id="feed-heading">Live Commentary</h1>
      </div>
      <ol className="ball-feed">
        {[...balls].reverse().map((ball) => {
          const isFour = ball.runsBatter === 4 && !ball.wicket;
          const isSix = ball.runsBatter === 6 && !ball.wicket;
          const chip = ball.wicket ? 'W' : ball.extraType === 'wide' ? 'Wd' : ball.extraType === 'noball' ? 'Nb' : ball.runsBatter;
          const chipClass = ball.wicket ? 'chip-w' : isSix ? 'chip-6' : isFour ? 'chip-4' : ball.extraType ? 'chip-extra' : ball.runsBatter === 0 ? 'chip-0' : 'chip-run';
          return (
            <li key={ball.seq} className={`ball-row ${ball.wicket ? 'is-wicket' : ''}`}>
              <span className="ball-label tabular">{ball.label}</span>
              <span className={`ball-chip tabular ${chipClass}`}>{chip}</span>
              <p className="ball-text">
                {ball.batter && ball.bowler && (
                  <strong className="ball-actors">{ball.bowler} to {ball.batter}: </strong>
                )}
                {ball.liveCommentary?.text || ball.commentary?.text || 'Commentary pending.'}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
