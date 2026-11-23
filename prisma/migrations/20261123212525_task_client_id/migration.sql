-- AlterTable
ALTER TABLE "task" ADD COLUMN     "clientId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "task_userId_clientId_key" ON "task"("userId", "clientId");

