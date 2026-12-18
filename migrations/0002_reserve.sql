-- Reserve auf RunPod Serverless: eigene Buchhaltung, getrennt vom monatlichen Modal-Guthaben.
-- Das RunPod-Guthaben füllt sich nicht nach; gezählt wird deshalb über alle Tage.
ALTER TABLE budget_daily ADD COLUMN reserve_seconds REAL NOT NULL DEFAULT 0;
ALTER TABLE budget_daily ADD COLUMN reserve_calls INTEGER NOT NULL DEFAULT 0;
