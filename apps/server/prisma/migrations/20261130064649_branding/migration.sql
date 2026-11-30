-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "brandColor" TEXT NOT NULL DEFAULT '#1f2937',
ADD COLUMN     "introText" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "logoKey" TEXT,
ADD COLUMN     "outroText" TEXT NOT NULL DEFAULT '';
