import { Analytics } from '@vercel/analytics/react';
import { MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './components/App.js';
import { Landing } from './components/landing/Landing.js';
import { applyNoTrackParam, dropIfNoTrack } from './no-track.js';
import { canonicalisePath, isLandingPath } from './router.js';

// before the first render, so the app never sees a path it doesn't route
canonicalisePath();
// before analytics loads, so the first page view is already dropped
applyNoTrackParam(window.location.search);

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('index.html is missing the #root element');

createRoot(rootEl).render(
  <StrictMode>
    {/* backstop for reduced motion; web/motion.ts handles what this misses */}
    <MotionConfig reducedMotion="user">
      {/* "/" is the landing page; every /app path is the coaching app */}
      {isLandingPath(window.location.pathname) ? <Landing /> : <App />}
    </MotionConfig>
    {/* production only: in dev the package loads its debug script from
        va.vercel-scripts.com, which the csp rightly blocks. in production it
        loads /_vercel/insights/script.js from our own domain, cookieless */}
    {import.meta.env.PROD && <Analytics beforeSend={dropIfNoTrack} />}
  </StrictMode>,
);
