-- CreateEnum
CREATE TYPE "MaterialCategory" AS ENUM ('WOOD', 'LAMINATE', 'STONE', 'TILE', 'METAL', 'GLASS', 'PAINT', 'FABRIC', 'OTHER');

-- CreateTable
CREATE TABLE "Material" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "MaterialCategory" NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#ffffff',
    "roughness" DOUBLE PRECISION NOT NULL DEFAULT 0.6,
    "metalness" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "widthMm" INTEGER NOT NULL DEFAULT 1000,
    "heightMm" INTEGER NOT NULL DEFAULT 1000,
    "colorMap" TEXT,
    "normalMap" TEXT,
    "roughnessMap" TEXT,
    "source" TEXT NOT NULL,
    "license" TEXT NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Material_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaterialAlias" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "sourceName" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MaterialAlias_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Material_companyId_idx" ON "Material"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "MaterialAlias_companyId_sourceName_key" ON "MaterialAlias"("companyId", "sourceName");

-- AddForeignKey
ALTER TABLE "Material" ADD CONSTRAINT "Material_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialAlias" ADD CONSTRAINT "MaterialAlias_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialAlias" ADD CONSTRAINT "MaterialAlias_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE CASCADE ON UPDATE CASCADE;
