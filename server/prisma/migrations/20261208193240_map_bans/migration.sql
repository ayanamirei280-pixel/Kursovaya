-- CreateTable
CREATE TABLE "MapBan" (
    "id" SERIAL NOT NULL,
    "matchId" INTEGER NOT NULL,
    "teamId" INTEGER NOT NULL,
    "mapName" TEXT NOT NULL,

    CONSTRAINT "MapBan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MapBan_matchId_mapName_key" ON "MapBan"("matchId", "mapName");

-- AddForeignKey
ALTER TABLE "MapBan" ADD CONSTRAINT "MapBan_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MapBan" ADD CONSTRAINT "MapBan_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
