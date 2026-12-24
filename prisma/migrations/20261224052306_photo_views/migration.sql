-- CreateEnum
CREATE TYPE "MediaView" AS ENUM ('FRONT', 'BACK', 'LEFT', 'RIGHT', 'TOP', 'BOTTOM', 'DETAIL', 'DAMAGE', 'SPIN');

-- AlterTable
ALTER TABLE "MediaAsset" ADD COLUMN     "credit" TEXT,
ADD COLUMN     "marks" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "view" "MediaView";
