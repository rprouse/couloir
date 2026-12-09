-- Migration 8: route kinds (Phase 27).
-- What part of a day a route is: 'access' | 'run' | 'tour' | 'other'.
-- Every existing route becomes 'other'. validRouteKind() reads anything else
-- as 'other'.
ALTER TABLE routes ADD COLUMN kind TEXT NOT NULL DEFAULT 'other';
