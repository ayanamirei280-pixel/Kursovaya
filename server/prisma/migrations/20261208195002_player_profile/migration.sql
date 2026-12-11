-- AlterTable
ALTER TABLE "Player" ADD COLUMN     "birthDate" TIMESTAMP(3),
ADD COLUMN     "twitchUrl" TEXT,
ADD COLUMN     "twitterUrl" TEXT;

-- AlterTable
ALTER TABLE "PlayerMapStats" ADD COLUMN     "awpKills" INTEGER,
ADD COLUMN     "clutchesWon" INTEGER,
ADD COLUMN     "tradeKills" INTEGER,
ADD COLUMN     "utilityDamage" INTEGER;
