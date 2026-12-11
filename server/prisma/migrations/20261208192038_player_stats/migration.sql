-- CreateTable
CREATE TABLE "PlayerMapStats" (
    "id" SERIAL NOT NULL,
    "matchMapId" INTEGER NOT NULL,
    "playerId" INTEGER NOT NULL,
    "teamId" INTEGER NOT NULL,
    "kills" INTEGER NOT NULL,
    "deaths" INTEGER NOT NULL,
    "assists" INTEGER NOT NULL,
    "headshots" INTEGER NOT NULL DEFAULT 0,
    "adr" DOUBLE PRECISION NOT NULL,
    "kast" DOUBLE PRECISION NOT NULL,
    "firstKills" INTEGER NOT NULL DEFAULT 0,
    "firstDeaths" INTEGER NOT NULL DEFAULT 0,
    "multiKillRounds" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PlayerMapStats_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlayerMapStats_playerId_idx" ON "PlayerMapStats"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "PlayerMapStats_matchMapId_playerId_key" ON "PlayerMapStats"("matchMapId", "playerId");

-- AddForeignKey
ALTER TABLE "PlayerMapStats" ADD CONSTRAINT "PlayerMapStats_matchMapId_fkey" FOREIGN KEY ("matchMapId") REFERENCES "MatchMap"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerMapStats" ADD CONSTRAINT "PlayerMapStats_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerMapStats" ADD CONSTRAINT "PlayerMapStats_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
