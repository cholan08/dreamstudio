-- CreateEnum
CREATE TYPE "ModelCategory" AS ENUM ('SEATING', 'TABLE', 'STORAGE', 'BED', 'LIGHTING', 'APPLIANCE', 'DECOR', 'PLANT', 'KITCHENWARE', 'OTHER');

-- CreateTable
CREATE TABLE "FurnitureModel" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "ModelCategory" NOT NULL,
    "fileKey" TEXT NOT NULL,
    "thumbnailKey" TEXT,
    "widthMm" INTEGER,
    "heightMm" INTEGER,
    "depthMm" INTEGER,
    "source" TEXT NOT NULL,
    "license" TEXT NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FurnitureModel_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FurnitureModel_companyId_idx" ON "FurnitureModel"("companyId");

-- AddForeignKey
ALTER TABLE "FurnitureModel" ADD CONSTRAINT "FurnitureModel_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
