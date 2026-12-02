-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Scan" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "url" TEXT NOT NULL,
    "host" TEXT NOT NULL,
    "businessName" TEXT NOT NULL,
    "score" INTEGER,
    "label" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'site',
    "parentId" TEXT,
    "report" TEXT NOT NULL,
    "leadSavedAt" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'done',
    "error" TEXT
);
INSERT INTO "new_Scan" ("businessName", "createdAt", "host", "id", "kind", "label", "leadSavedAt", "parentId", "report", "score", "url") SELECT "businessName", "createdAt", "host", "id", "kind", "label", "leadSavedAt", "parentId", "report", "score", "url" FROM "Scan";
DROP TABLE "Scan";
ALTER TABLE "new_Scan" RENAME TO "Scan";
CREATE INDEX "Scan_host_createdAt_idx" ON "Scan"("host", "createdAt");
CREATE INDEX "Scan_createdAt_idx" ON "Scan"("createdAt");
CREATE INDEX "Scan_parentId_idx" ON "Scan"("parentId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
