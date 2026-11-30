-- AlterTable
ALTER TABLE "Material" ADD COLUMN     "brand" TEXT,
ADD COLUMN     "code" TEXT;

-- CreateIndex
CREATE INDEX "Material_companyId_code_idx" ON "Material"("companyId", "code");
