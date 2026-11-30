-- CreateEnum
CREATE TYPE "RenderType" AS ENUM ('IMAGE', 'VIDEO');

-- CreateTable
CREATE TABLE "Render" (
    "id" TEXT NOT NULL,
    "importId" TEXT NOT NULL,
    "type" "RenderType" NOT NULL DEFAULT 'IMAGE',
    "format" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "settings" JSONB NOT NULL,
    "fileKey" TEXT NOT NULL,
    "thumbnailKey" TEXT,
    "createdById" TEXT,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Render_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Render_importId_idx" ON "Render"("importId");

-- AddForeignKey
ALTER TABLE "Render" ADD CONSTRAINT "Render_importId_fkey" FOREIGN KEY ("importId") REFERENCES "Import"("id") ON DELETE CASCADE ON UPDATE CASCADE;
